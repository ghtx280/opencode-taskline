import {
  applyProjectMeta,
  normalizeBoard,
  type Board,
  type ProjectMeta,
  type Status,
  STATUSES,
} from "./board.ts"

export interface StorageLike {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<void>
  remove(key: string): Promise<void>
  scan(options: { prefix: string; after?: string; limit?: number }): Promise<{
    entries: readonly { key: string; value: unknown }[]
    next?: string
  }>
}

export interface ProjectSummary {
  projectId: string
  name: string | null
  directory: string | null
  updatedAt: number
  total: number
  openCount: number
  counts: Record<Status, number>
}

function normalizeMeta(meta?: ProjectMeta | null): ProjectMeta | undefined {
  if (!meta) return undefined
  const normalized: ProjectMeta = {}
  if (typeof meta.projectName === "string" && meta.projectName.trim()) normalized.projectName = meta.projectName.trim()
  if (typeof meta.projectDirectory === "string" && meta.projectDirectory.trim()) {
    normalized.projectDirectory = meta.projectDirectory.trim()
  }
  return normalized.projectName || normalized.projectDirectory ? normalized : undefined
}

function summarizeBoard(board: Board): ProjectSummary {
  const counts: Record<Status, number> = {
    backlog: 0,
    in_progress: 0,
    review: 0,
    rework: 0,
    done: 0,
  }
  for (const task of board.tasks) counts[task.status] += 1
  const total = board.tasks.length
  return {
    projectId: board.projectId,
    name: board.projectName,
    directory: board.projectDirectory,
    updatedAt: board.updatedAt,
    total,
    openCount: total - counts.done,
    counts,
  }
}

export class TodoService {
  private readonly cache = new Map<string, Board>()
  private readonly queues = new Map<string, Promise<unknown>>()

  constructor(
    private readonly storage: StorageLike,
    private readonly onChange?: (projectId: string) => Promise<void> | void,
  ) {}

  private key(projectId: string): string {
    return `board:${projectId}`
  }

  private enqueue<T>(projectId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(projectId) ?? Promise.resolve()
    const next = previous.catch(() => undefined).then(fn)
    this.queues.set(projectId, next)
    void next
      .finally(() => {
        if (this.queues.get(projectId) === next) this.queues.delete(projectId)
      })
      .catch(() => undefined)
    return next
  }

  private async load(projectId: string): Promise<Board> {
    // The plugin can be loaded in more than one location/instance, so storage is always
    // the source of truth. Never serve a long-lived cached board.
    const raw = await this.storage.get(this.key(projectId))
    const board = normalizeBoard(raw, projectId)
    this.cache.set(projectId, board)
    return board
  }

  async readBoard(projectId: string, meta?: ProjectMeta | null): Promise<Board> {
    const normalizedMeta = normalizeMeta(meta)
    return this.enqueue(projectId, async () => {
      const stored = await this.load(projectId)
      const next = structuredClone(stored)
      if (!normalizedMeta) return next
      if (applyProjectMeta(next, normalizedMeta) && next.tasks.length > 0) {
        await this.storage.set(this.key(projectId), next)
      }
      this.cache.set(projectId, next)
      return next
    })
  }

  async mutate<T>(
    projectId: string,
    meta: ProjectMeta | null | undefined,
    fn: (board: Board, now: number) => T,
  ): Promise<{ board: Board; result: T }> {
    const normalizedMeta = normalizeMeta(meta)
    return this.enqueue(projectId, async () => {
      const stored = await this.load(projectId)
      const board = structuredClone(stored)
      applyProjectMeta(board, normalizedMeta)
      const now = Date.now()
      const result = fn(board, now)
      board.updatedAt = now
      if (board.tasks.length === 0) await this.storage.remove(this.key(projectId))
      else await this.storage.set(this.key(projectId), board)
      this.cache.set(projectId, board)
      try {
        await this.onChange?.(projectId)
      } catch {
        // Event delivery must never fail the mutation.
      }
      return { board, result }
    })
  }

  async listProjects(): Promise<ProjectSummary[]> {
    const entries: { key: string; value: unknown }[] = []
    let after: string | undefined
    for (let pageIndex = 0; pageIndex < 100; pageIndex += 1) {
      const page = await this.storage.scan({
        prefix: "board:",
        limit: 100,
        ...(after ? { after } : {}),
      })
      entries.push(...page.entries)
      if (!page.next) break
      after = page.next
    }
    const boards = new Map<string, Board>()
    for (const entry of entries) {
      if (!entry.key.startsWith("board:")) continue
      const projectId = entry.key.slice("board:".length)
      boards.set(projectId, normalizeBoard(entry.value, projectId))
    }
    return [...boards.values()]
      .map(summarizeBoard)
      .filter((summary) => summary.total > 0)
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }
}

export function statusCounts(tasks: Board["tasks"]): Record<Status, number> {
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0])) as Record<Status, number>
  for (const task of tasks) counts[task.status] += 1
  return counts
}
