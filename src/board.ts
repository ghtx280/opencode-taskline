export const STATUSES = ["backlog", "in_progress", "review", "rework", "done"] as const
export type Status = (typeof STATUSES)[number]

export const PRIORITIES = ["urgent", "high", "medium", "low"] as const
export type Priority = (typeof PRIORITIES)[number]

export const SUBTASK_STATUSES = ["backlog", "in_progress", "done"] as const
export type SubtaskStatus = (typeof SUBTASK_STATUSES)[number]

export const SUBTASK_KINDS = ["task", "fix"] as const
export type SubtaskKind = (typeof SUBTASK_KINDS)[number]

export type Actor = "user" | "agent" | "system"

export const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
}

export type ActivityKind =
  | "created"
  | "status"
  | "priority"
  | "due"
  | "updated"
  | "subtask_added"
  | "subtask_status"
  | "subtask_removed"
  | "review_requested"

export interface ActivityEntry {
  at: number
  actor: Actor
  kind: ActivityKind
  from?: string | null
  to?: string | null
  note?: string
}

export interface Subtask {
  id: string
  title: string
  kind: SubtaskKind
  status: SubtaskStatus
  createdAt: number
  updatedAt: number
  completedAt: number | null
}

export interface Task {
  id: string
  title: string
  description: string
  status: Status
  priority: Priority
  dueDate: string | null
  createdAt: number
  updatedAt: number
  startedAt: number | null
  submittedAt: number | null
  completedAt: number | null
  order: number
  nextSubtaskNumber: number
  subtasks: Subtask[]
  activity: ActivityEntry[]
  reviewRound: number
  lastSessionId: string | null
}

export interface Board {
  version: 1
  projectId: string
  projectName: string | null
  projectDirectory: string | null
  nextTaskNumber: number
  tasks: Task[]
  updatedAt: number
}

export interface ProjectMeta {
  projectName?: string | null
  projectDirectory?: string | null
}

export class TodoError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "TodoError"
  }
}

const ACTIVITY_LIMIT = 80

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

export function isStatus(value: unknown): value is Status {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value)
}

export function isPriority(value: unknown): value is Priority {
  return typeof value === "string" && (PRIORITIES as readonly string[]).includes(value)
}

export function isSubtaskStatus(value: unknown): value is SubtaskStatus {
  return typeof value === "string" && (SUBTASK_STATUSES as readonly string[]).includes(value)
}

export function isSubtaskKind(value: unknown): value is SubtaskKind {
  return typeof value === "string" && (SUBTASK_KINDS as readonly string[]).includes(value)
}

export function requireStatus(value: unknown): Status {
  if (!isStatus(value)) throw new TodoError(`Invalid status "${String(value)}". Use one of: ${STATUSES.join(", ")}.`)
  return value
}

export function requirePriority(value: unknown): Priority {
  if (!isPriority(value)) throw new TodoError(`Invalid priority "${String(value)}". Use one of: ${PRIORITIES.join(", ")}.`)
  return value
}

export function requireSubtaskStatus(value: unknown): SubtaskStatus {
  if (!isSubtaskStatus(value)) {
    throw new TodoError(`Invalid subtask status "${String(value)}". Use one of: ${SUBTASK_STATUSES.join(", ")}.`)
  }
  return value
}

export function requireSubtaskKind(value: unknown): SubtaskKind {
  if (!isSubtaskKind(value)) throw new TodoError(`Invalid subtask kind "${String(value)}". Use one of: ${SUBTASK_KINDS.join(", ")}.`)
  return value
}

export function requireTitle(value: unknown, field = "title"): string {
  if (typeof value !== "string" || value.trim() === "") throw new TodoError(`${field} must be a non-empty string.`)
  return value.trim()
}

export function requireDescription(value: unknown, field = "description"): string {
  if (typeof value !== "string" || value.trim() === "") throw new TodoError(`${field} must be a non-empty string.`)
  return value.trim()
}

export function localDateString(timestamp: number = Date.now()): string {
  const date = new Date(timestamp)
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}

export function normalizeDueDate(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (text === "") return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new TodoError(`Invalid due date "${text}". Use YYYY-MM-DD or an empty value to clear it.`)
  }
  const [yearText, monthText, dayText] = text.split("-")
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new TodoError(`Invalid due date "${text}". The calendar date does not exist.`)
  }
  return text
}

export function normalizeTaskId(value: unknown): string {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return String(value)
  if (typeof value !== "string") throw new TodoError("Task id must be a task number, like 1.")
  let raw = value.trim()
  if (!raw) throw new TodoError("Task id is empty.")
  // Backward compatibility with the old "T-1" ids.
  if (/^t-\d+$/i.test(raw)) raw = raw.slice(2)
  if (!/^\d+$/.test(raw)) throw new TodoError(`Invalid task id "${value}". Use a local project task number, like 1.`)
  return String(Number(raw))
}

export function normalizeSubtaskId(value: unknown): string {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return String(value)
  if (typeof value !== "string") throw new TodoError("Subtask id must be a number like 1.1.")
  let raw = value.trim()
  if (!raw) throw new TodoError("Subtask id is empty.")
  // Backward compatibility with the old "T-1.1" ids.
  if (/^t-\d+(?:\.\d+)?$/i.test(raw)) raw = raw.slice(2)
  const match = raw.match(/^(\d+)(?:\.(\d+))?$/)
  if (!match) throw new TodoError(`Invalid subtask id "${value}". Use a subtask number like 1.1.`)
  const taskPart = String(Number(match[1]))
  return match[2] === undefined ? taskPart : `${taskPart}.${String(Number(match[2]))}`
}

export function createEmptyBoard(projectId: string, meta?: ProjectMeta): Board {
  return {
    version: 1,
    projectId,
    projectName: meta?.projectName ?? null,
    projectDirectory: meta?.projectDirectory ?? null,
    nextTaskNumber: 1,
    tasks: [],
    updatedAt: Date.now(),
  }
}

function normalizeActivity(raw: unknown): ActivityEntry | null {
  if (!isRecord(raw)) return null
  const kind = asString(raw.kind)
  if (!kind) return null
  const actor: Actor = raw.actor === "user" || raw.actor === "agent" || raw.actor === "system" ? raw.actor : "system"
  const entry: ActivityEntry = {
    at: asNumber(raw.at, Date.now()),
    actor,
    kind: kind as ActivityKind,
  }
  const migrate = (text: string) => text.replace(/\bT-(\d+)/gi, "$1")
  if (typeof raw.from === "string") entry.from = migrate(raw.from)
  if (typeof raw.to === "string") entry.to = migrate(raw.to)
  else if (raw.to === null) entry.to = null
  if (typeof raw.note === "string") entry.note = migrate(raw.note)
  return entry
}

function normalizeSubtask(raw: unknown, taskId: string, index: number): Subtask {
  const source = isRecord(raw) ? raw : {}
  const fallbackId = `${taskId}.${index + 1}`
  const status: SubtaskStatus = isSubtaskStatus(source.status) ? source.status : "backlog"
  let id = fallbackId
  if (typeof source.id === "string" && source.id.trim()) {
    try {
      id = normalizeSubtaskId(source.id)
    } catch {
      id = fallbackId
    }
  }
  return {
    id,
    title: typeof source.title === "string" && source.title.trim() ? source.title.trim() : "Subtask",
    kind: isSubtaskKind(source.kind) ? source.kind : "task",
    status,
    createdAt: asNumber(source.createdAt, Date.now()),
    updatedAt: asNumber(source.updatedAt, asNumber(source.createdAt, Date.now())),
    completedAt: status === "done" ? asNullableNumber(source.completedAt) ?? asNumber(source.updatedAt, Date.now()) : null,
  }
}

function normalizeTask(raw: unknown, index: number): Task {
  const source = isRecord(raw) ? raw : {}
  const status: Status = isStatus(source.status) ? source.status : "backlog"
  let id = String(index + 1)
  if (typeof source.id === "string" && source.id.trim()) {
    try {
      id = normalizeTaskId(source.id)
    } catch {
      id = String(index + 1)
    }
  }
  const rawSubtasks = Array.isArray(source.subtasks) ? source.subtasks : []
  const subtasks = rawSubtasks.map((subtask, subIndex) => normalizeSubtask(subtask, id, subIndex))
  let nextSubtaskNumber = Math.max(1, Math.trunc(asNumber(source.nextSubtaskNumber, 1)))
  for (const subtask of subtasks) {
    const match = subtask.id.match(/\.(\d+)$/)
    if (match) nextSubtaskNumber = Math.max(nextSubtaskNumber, Number(match[1]) + 1)
  }
  const rawActivity = Array.isArray(source.activity) ? source.activity : []
  const activity = rawActivity.map(normalizeActivity).filter((entry): entry is ActivityEntry => entry !== null).slice(-ACTIVITY_LIMIT)
  return {
    id,
    title: asString(source.title, "").trim(),
    description: asString(source.description, ""),
    status,
    priority: isPriority(source.priority) ? source.priority : "medium",
    dueDate: typeof source.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(source.dueDate) ? source.dueDate : null,
    createdAt: asNumber(source.createdAt, Date.now()),
    updatedAt: asNumber(source.updatedAt, asNumber(source.createdAt, Date.now())),
    startedAt: asNullableNumber(source.startedAt),
    submittedAt: asNullableNumber(source.submittedAt),
    completedAt: asNullableNumber(source.completedAt),
    order: asNumber(source.order, index),
    nextSubtaskNumber,
    subtasks,
    activity,
    reviewRound: Math.max(0, Math.trunc(asNumber(source.reviewRound, 0))),
    lastSessionId: typeof source.lastSessionId === "string" ? source.lastSessionId : null,
  }
}

export function normalizeBoard(raw: unknown, projectId: string, meta?: ProjectMeta): Board {
  if (!isRecord(raw)) return createEmptyBoard(projectId, meta)
  const rawTasks = Array.isArray(raw.tasks) ? raw.tasks : []
  const tasks = rawTasks.map((task, index) => normalizeTask(task, index))
  let maxTaskNumber = 0
  for (const task of tasks) {
    const match = task.id.match(/^(\d+)$/)
    if (match) maxTaskNumber = Math.max(maxTaskNumber, Number(match[1]))
  }
  const nextTaskNumber = Math.max(1, maxTaskNumber + 1, Math.trunc(asNumber(raw.nextTaskNumber, 1)))
  return {
    version: 1,
    projectId,
    projectName: typeof raw.projectName === "string" ? raw.projectName : meta?.projectName ?? null,
    projectDirectory: typeof raw.projectDirectory === "string" ? raw.projectDirectory : meta?.projectDirectory ?? null,
    nextTaskNumber,
    tasks,
    updatedAt: asNumber(raw.updatedAt, Date.now()),
  }
}

export function applyProjectMeta(board: Board, meta?: ProjectMeta): boolean {
  if (!meta) return false
  let changed = false
  if (typeof meta.projectName === "string" && meta.projectName.trim() && meta.projectName !== board.projectName) {
    board.projectName = meta.projectName
    changed = true
  }
  if (
    typeof meta.projectDirectory === "string" &&
    meta.projectDirectory.trim() &&
    meta.projectDirectory !== board.projectDirectory
  ) {
    board.projectDirectory = meta.projectDirectory
    changed = true
  }
  return changed
}

function addActivity(task: Task, entry: ActivityEntry): void {
  task.activity.push(entry)
  if (task.activity.length > ACTIVITY_LIMIT) task.activity.splice(0, task.activity.length - ACTIVITY_LIMIT)
}

export function compareTasks(a: Task, b: Task): number {
  const priority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
  if (priority !== 0) return priority
  const aDue = a.dueDate
  const bDue = b.dueDate
  if (aDue !== bDue) {
    if (aDue && !bDue) return -1
    if (!aDue && bDue) return 1
    if (aDue && bDue) return aDue.localeCompare(bDue)
  }
  if (a.order !== b.order) return a.order - b.order
  return a.createdAt - b.createdAt
}

export function sortTasks(tasks: readonly Task[]): Task[] {
  return [...tasks].sort(compareTasks)
}

export function hasOpenSubtasks(task: Task): boolean {
  return task.subtasks.some((subtask) => subtask.status !== "done")
}

export function openSubtasks(task: Task): Subtask[] {
  return task.subtasks.filter((subtask) => subtask.status !== "done")
}

export function nextOpenSubtask(task: Task): Subtask | null {
  const active = task.subtasks.find((subtask) => subtask.status === "in_progress")
  if (active) return active
  return task.subtasks.find((subtask) => subtask.status === "backlog") ?? null
}

export function findTask(board: Board, taskId: unknown): Task | undefined {
  const id = normalizeTaskId(taskId)
  return board.tasks.find((task) => task.id === id)
}

export function requireTask(board: Board, taskId: unknown): Task {
  const id = normalizeTaskId(taskId)
  const task = board.tasks.find((item) => item.id === id)
  if (!task) throw new TodoError(`Task ${id} was not found in this project.`)
  return task
}

export function findSubtask(task: Task, subtaskId: unknown): Subtask | undefined {
  const id = normalizeSubtaskId(subtaskId)
  return task.subtasks.find((subtask) => subtask.id === id)
}

export function requireSubtask(task: Task, subtaskId: unknown): Subtask {
  const id = normalizeSubtaskId(subtaskId)
  const subtask = task.subtasks.find((item) => item.id === id)
  if (!subtask) {
    const available = task.subtasks.map((item) => item.id).join(", ") || "none"
    throw new TodoError(`Subtask ${id} was not found on ${task.id}. Available subtasks: ${available}.`)
  }
  return subtask
}

function changeStatus(task: Task, next: Status, actor: Actor, now: number, note?: string): boolean {
  const previous = task.status
  if (previous === next) return false
  task.status = next
  if (next === "in_progress") {
    task.startedAt = task.startedAt ?? now
    task.completedAt = null
  } else if (next === "review") {
    task.submittedAt = now
    task.completedAt = null
  } else if (next === "done") {
    task.completedAt = now
  } else if (next === "backlog") {
    task.startedAt = null
    task.submittedAt = null
    task.completedAt = null
  } else if (next === "rework") {
    task.completedAt = null
  }
  task.updatedAt = now
  const entry: ActivityEntry = { at: now, actor, kind: "status", from: previous, to: next }
  if (note) entry.note = note
  addActivity(task, entry)
  return true
}

function reopenParentIfNeeded(task: Task, kind: SubtaskKind, actor: Actor, now: number, reason: string): boolean {
  if (task.status !== "review" && task.status !== "done") return false
  const next: Status = kind === "fix" ? "rework" : "in_progress"
  return changeStatus(task, next, actor, now, reason)
}

function reconcileRework(task: Task, actor: Actor, now: number): boolean {
  if (task.status !== "rework" || hasOpenSubtasks(task)) return false
  return changeStatus(task, "review", actor, now, "all fixes done")
}

function nextOrder(board: Board): number {
  return board.tasks.reduce((max, task) => Math.max(max, task.order), -1) + 1
}

export interface CreateTaskInput {
  title?: unknown
  description?: unknown
  priority?: unknown
  dueDate?: unknown
  status?: unknown
}

export function createTask(board: Board, input: CreateTaskInput, actor: Actor, now = Date.now()): Task {
  const description = requireDescription(input.description)
  let title = ""
  if (input.title !== undefined && input.title !== null) {
    if (typeof input.title !== "string") throw new TodoError("title must be a string.")
    title = input.title.trim()
  }
  const priority: Priority = input.priority === undefined || input.priority === null ? "medium" : requirePriority(input.priority)
  const dueDate = input.dueDate === undefined ? localDateString(now) : normalizeDueDate(input.dueDate)
  const status: Status = input.status === undefined || input.status === null ? "backlog" : requireStatus(input.status)
  if (status !== "backlog" && status !== "in_progress") {
    throw new TodoError("New tasks can only start in backlog or in_progress.")
  }
  const id = String(board.nextTaskNumber)
  board.nextTaskNumber += 1
  const task: Task = {
    id,
    title,
    description,
    status,
    priority,
    dueDate,
    createdAt: now,
    updatedAt: now,
    startedAt: status === "in_progress" ? now : null,
    submittedAt: null,
    completedAt: null,
    order: nextOrder(board),
    nextSubtaskNumber: 1,
    subtasks: [],
    activity: [],
    reviewRound: 0,
    lastSessionId: null,
  }
  addActivity(task, { at: now, actor, kind: "created" })
  board.tasks.push(task)
  board.updatedAt = now
  return task
}

export interface UpdateTaskInput {
  title?: unknown
  description?: unknown
  priority?: unknown
  dueDate?: unknown
  status?: unknown
}

export function updateTask(
  board: Board,
  taskId: unknown,
  patch: UpdateTaskInput,
  actor: Actor,
  now = Date.now(),
): Task {
  const task = requireTask(board, taskId)
  let touched = false

  if (patch.title !== undefined) {
    if (typeof patch.title !== "string") throw new TodoError("title must be a string.")
    const title = patch.title.trim()
    if (title !== task.title) {
      task.title = title
      addActivity(task, { at: now, actor, kind: "updated", note: "title" })
      touched = true
    }
  }
  if (patch.description !== undefined) {
    const description = requireDescription(patch.description)
    if (description !== task.description) {
      task.description = description
      addActivity(task, { at: now, actor, kind: "updated", note: "description" })
      touched = true
    }
  }
  if (patch.priority !== undefined) {
    const priority = requirePriority(patch.priority)
    if (priority !== task.priority) {
      const previous = task.priority
      task.priority = priority
      addActivity(task, { at: now, actor, kind: "priority", from: previous, to: priority })
      touched = true
    }
  }
  if (patch.dueDate !== undefined) {
    const dueDate = normalizeDueDate(patch.dueDate)
    if (dueDate !== task.dueDate) {
      const previous = task.dueDate
      task.dueDate = dueDate
      addActivity(task, { at: now, actor, kind: "due", from: previous, to: dueDate })
      touched = true
    }
  }
  if (patch.status !== undefined) {
    const status = requireStatus(patch.status)
    if (status !== task.status) {
      changeStatus(task, status, actor, now, "manual")
      touched = true
    }
  }
  if (touched) {
    task.updatedAt = now
    board.updatedAt = now
  }
  return task
}

export function deleteTask(board: Board, taskId: unknown, now = Date.now()): Task {
  const task = requireTask(board, taskId)
  board.tasks = board.tasks.filter((item) => item.id !== task.id)
  board.updatedAt = now
  return task
}

export interface AddSubtaskInput {
  title?: unknown
  kind?: unknown
  status?: unknown
}

export function addSubtask(
  board: Board,
  taskId: unknown,
  input: AddSubtaskInput,
  actor: Actor,
  now = Date.now(),
): Subtask {
  const task = requireTask(board, taskId)
  const title = requireTitle(input.title, "subtask title")
  const kind: SubtaskKind = input.kind === undefined || input.kind === null ? "task" : requireSubtaskKind(input.kind)
  const status: SubtaskStatus =
    input.status === undefined || input.status === null ? "backlog" : requireSubtaskStatus(input.status)
  const subtask: Subtask = {
    id: `${task.id}.${task.nextSubtaskNumber}`,
    title,
    kind,
    status,
    createdAt: now,
    updatedAt: now,
    completedAt: status === "done" ? now : null,
  }
  task.nextSubtaskNumber += 1
  task.subtasks.push(subtask)
  task.updatedAt = now
  board.updatedAt = now
  addActivity(task, { at: now, actor, kind: "subtask_added", note: `${subtask.id} ${title}` })
  if (status !== "done") {
    reopenParentIfNeeded(task, kind, actor, now, "open subtask added")
  } else {
    reconcileRework(task, actor, now)
  }
  return subtask
}

export interface UpdateSubtaskInput {
  title?: unknown
  kind?: unknown
  status?: unknown
}

export function updateSubtask(
  board: Board,
  taskId: unknown,
  subtaskId: unknown,
  patch: UpdateSubtaskInput,
  actor: Actor,
  now = Date.now(),
): { task: Task; subtask: Subtask; parentMovedToReview: boolean } {
  const task = requireTask(board, taskId)
  const subtask = requireSubtask(task, subtaskId)
  const parentBefore = task.status
  let touched = false

  if (patch.title !== undefined) {
    const title = requireTitle(patch.title, "subtask title")
    if (title !== subtask.title) {
      subtask.title = title
      subtask.updatedAt = now
      addActivity(task, { at: now, actor, kind: "updated", note: `subtask title ${subtask.id}` })
      touched = true
    }
  }
  if (patch.kind !== undefined) {
    const kind = requireSubtaskKind(patch.kind)
    if (kind !== subtask.kind) {
      subtask.kind = kind
      subtask.updatedAt = now
      addActivity(task, { at: now, actor, kind: "updated", note: `subtask kind ${subtask.id}` })
      touched = true
    }
  }
  if (patch.status !== undefined) {
    const status = requireSubtaskStatus(patch.status)
    if (status !== subtask.status) {
      const previous = subtask.status
      subtask.status = status
      subtask.updatedAt = now
      subtask.completedAt = status === "done" ? now : null
      addActivity(task, {
        at: now,
        actor,
        kind: "subtask_status",
        from: previous,
        to: status,
        note: `${subtask.id} ${subtask.title}`,
      })
      touched = true
      if (status === "done") {
        reconcileRework(task, actor, now)
      } else {
        reopenParentIfNeeded(task, subtask.kind, actor, now, "open subtask")
        if (status === "in_progress" && task.status === "backlog") {
          changeStatus(task, "in_progress", actor, now, "subtask started")
        }
      }
    }
  }
  if (touched) {
    task.updatedAt = now
    board.updatedAt = now
  }
  return {
    task,
    subtask,
    parentMovedToReview: parentBefore === "rework" && task.status === "review",
  }
}

export function deleteSubtask(
  board: Board,
  taskId: unknown,
  subtaskId: unknown,
  actor: Actor,
  now = Date.now(),
): { task: Task; parentMovedToReview: boolean } {
  const task = requireTask(board, taskId)
  const subtask = requireSubtask(task, subtaskId)
  const parentBefore = task.status
  task.subtasks = task.subtasks.filter((item) => item.id !== subtask.id)
  task.updatedAt = now
  board.updatedAt = now
  addActivity(task, { at: now, actor, kind: "subtask_removed", note: `${subtask.id} ${subtask.title}` })
  reconcileRework(task, actor, now)
  return { task, parentMovedToReview: parentBefore === "rework" && task.status === "review" }
}

export function requestChanges(
  board: Board,
  taskId: unknown,
  fixesRaw: unknown,
  actor: Actor,
  now = Date.now(),
): { task: Task; added: Subtask[] } {
  const task = requireTask(board, taskId)
  const fixes = Array.isArray(fixesRaw)
    ? fixesRaw
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter((item) => item.length > 0)
    : []
  if (fixes.length === 0) throw new TodoError("Provide at least one fix in the fixes list.")
  if (task.status !== "rework") {
    changeStatus(task, "rework", actor, now, "changes requested")
  }
  task.reviewRound += 1
  const added = fixes.map((title) => addSubtask(board, task.id, { title, kind: "fix", status: "backlog" }, actor, now))
  addActivity(task, {
    at: now,
    actor,
    kind: "review_requested",
    note: `${fixes.length} fix${fixes.length === 1 ? "" : "es"}`,
  })
  task.updatedAt = now
  board.updatedAt = now
  return { task, added }
}

export function startTask(
  board: Board,
  taskId: unknown,
  sessionId: string | null,
  actor: Actor,
  now = Date.now(),
): { task: Task; already: boolean } {
  const task = requireTask(board, taskId)
  if (task.status === "in_progress") return { task, already: true }
  if (task.status === "review" || task.status === "done") {
    throw new TodoError(`Task ${task.id} is ${task.status}; only backlog or rework tasks can be started.`)
  }
  if (task.status === "rework") {
    const pending = nextOpenSubtask(task)
    if (pending) {
      throw new TodoError(
        `Task ${task.id} is in rework with open fixes. Start the next fix with todo_start_subtask: taskId="${task.id}", subtaskId="${pending.id}".`,
      )
    }
  }
  changeStatus(task, "in_progress", actor, now)
  task.startedAt = now
  if (sessionId) task.lastSessionId = sessionId
  board.updatedAt = now
  return { task, already: false }
}

export function submitTask(
  board: Board,
  taskId: unknown,
  summary: string | null,
  sessionId: string | null,
  actor: Actor,
  now = Date.now(),
): { task: Task; already: boolean } {
  const task = requireTask(board, taskId)
  if (task.status === "review") return { task, already: true }
  if (task.status !== "in_progress") {
    throw new TodoError(`Task ${task.id} is ${task.status}; only an in-progress task can be submitted for review.`)
  }
  if (hasOpenSubtasks(task)) {
    const open = openSubtasks(task)
      .map((subtask) => subtask.id)
      .join(", ")
    throw new TodoError(`Task ${task.id} still has open subtasks/fixes: ${open}. Complete them before submitting for review.`)
  }
  changeStatus(task, "review", actor, now, summary?.trim() || undefined)
  if (sessionId) task.lastSessionId = sessionId
  board.updatedAt = now
  return { task, already: false }
}

export function startSubtask(
  board: Board,
  taskId: unknown,
  subtaskId: unknown,
  sessionId: string | null,
  actor: Actor,
  now = Date.now(),
): { task: Task; subtask: Subtask; already: boolean } {
  const task = requireTask(board, taskId)
  const subtask = requireSubtask(task, subtaskId)
  if (task.status === "review" || task.status === "done") {
    throw new TodoError(`Task ${task.id} is ${task.status}; request changes first before starting its subtasks.`)
  }
  if (subtask.status === "done") {
    throw new TodoError(`Subtask ${subtask.id} is already done.`)
  }
  if (subtask.status === "in_progress") return { task, subtask, already: true }
  const previous = subtask.status
  subtask.status = "in_progress"
  subtask.updatedAt = now
  addActivity(task, {
    at: now,
    actor,
    kind: "subtask_status",
    from: previous,
    to: "in_progress",
    note: `${subtask.id} ${subtask.title}`,
  })
  if (task.status === "backlog") {
    changeStatus(task, "in_progress", actor, now, "subtask started")
  }
  if (sessionId) task.lastSessionId = sessionId
  task.updatedAt = now
  board.updatedAt = now
  return { task, subtask, already: false }
}

export function completeSubtask(
  board: Board,
  taskId: unknown,
  subtaskId: unknown,
  actor: Actor,
  now = Date.now(),
): { task: Task; subtask: Subtask; already: boolean; parentMovedToReview: boolean } {
  const task = requireTask(board, taskId)
  const subtask = requireSubtask(task, subtaskId)
  if (subtask.status === "done") {
    return { task, subtask, already: true, parentMovedToReview: false }
  }
  const parentBefore = task.status
  const previous = subtask.status
  subtask.status = "done"
  subtask.updatedAt = now
  subtask.completedAt = now
  addActivity(task, {
    at: now,
    actor,
    kind: "subtask_status",
    from: previous,
    to: "done",
    note: `${subtask.id} ${subtask.title}`,
  })
  reconcileRework(task, actor, now)
  task.updatedAt = now
  board.updatedAt = now
  return {
    task,
    subtask,
    already: false,
    parentMovedToReview: parentBefore === "rework" && task.status === "review",
  }
}

export function approveTask(
  board: Board,
  taskId: unknown,
  actor: Actor,
  now = Date.now(),
): { task: Task; already: boolean } {
  const task = requireTask(board, taskId)
  if (task.status === "done") return { task, already: true }
  if (task.status !== "review") {
    throw new TodoError(`Task ${task.id} is ${task.status}; only a task on review can be approved into done.`)
  }
  changeStatus(task, "done", actor, now, "approved by user")
  board.updatedAt = now
  return { task, already: false }
}

export interface NextTaskResult {
  task: Task
  mode: "resume" | "task" | "fix"
  subtask: Subtask | null
  queue: Task[]
}

export function nextTask(board: Board): NextTaskResult | null {
  const candidates = sortTasks(
    board.tasks.filter((task) => task.status === "in_progress" || task.status === "backlog" || task.status === "rework"),
  )
  if (candidates.length === 0) return null
  const active = candidates.filter((task) => task.status === "in_progress")
  const pool = active.length > 0 ? active : candidates
  const task = pool[0]
  if (!task) return null
  const fix = nextOpenSubtask(task)
  const useFix = !!fix && (task.status === "rework" || task.status === "in_progress")
  const mode: NextTaskResult["mode"] = task.status === "in_progress" ? "resume" : useFix ? "fix" : "task"
  return {
    task,
    mode,
    subtask: useFix ? fix : null,
    queue: candidates,
  }
}
