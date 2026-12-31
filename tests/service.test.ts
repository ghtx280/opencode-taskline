import { describe, expect, test } from "bun:test"
import { createTask, startTask, submitTask } from "../src/board.ts"
import { TodoService, type StorageLike } from "../src/service.ts"

class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, unknown>()

  async get(key: string): Promise<unknown> {
    const value = this.map.get(key)
    return value === undefined ? undefined : structuredClone(value)
  }

  async set(key: string, value: unknown): Promise<void> {
    this.map.set(key, structuredClone(value))
  }

  async remove(key: string): Promise<void> {
    this.map.delete(key)
  }

  async scan(options: { prefix: string; after?: string; limit?: number }): Promise<{
    entries: readonly { key: string; value: unknown }[]
    next?: string
  }> {
    const keys = [...this.map.keys()]
      .filter((key) => key.startsWith(options.prefix))
      .sort()
      .filter((key) => !options.after || key > options.after)
    const limit = options.limit ?? 100
    const page = keys.slice(0, limit)
    const entries = page.map((key) => ({ key, value: structuredClone(this.map.get(key)) }))
    const next = keys.length > limit ? page[page.length - 1] : undefined
    return next ? { entries, next } : { entries }
  }
}

describe("TodoService storage", () => {
  test("two plugin instances share the board through storage", async () => {
    const storage = new MemoryStorage()
    const a = new TodoService(storage)
    const b = new TodoService(storage)
    const meta = { projectName: "proj", projectDirectory: "/tmp/proj" }

    // b reads an empty board first (as RPC would before any task exists)
    expect((await b.readBoard("p1", meta)).tasks).toHaveLength(0)

    // a creates a task; b must see it immediately despite its earlier empty read
    const created = await a.mutate("p1", meta, (board, now) => createTask(board, { dueDate: "", description: "Test details", title: "Shared task" }, "user", now))
    expect(created.board.tasks.map((task) => task.id)).toEqual(["1"])
    const fromB = await b.readBoard("p1", meta)
    expect(fromB.tasks.map((task) => task.title)).toEqual(["Shared task"])

    // b mutates it; a must see the new state
    await b.mutate("p1", meta, (board, now) => startTask(board, "1", "ses_1", "agent", now))
    const fromA = await a.readBoard("p1", meta)
    expect(fromA.tasks[0]?.status).toBe("in_progress")

    const projects = await a.listProjects()
    expect(projects).toHaveLength(1)
    expect(projects[0]?.projectId).toBe("p1")
    expect(projects[0]?.counts.in_progress).toBe(1)
  })

  test("empty board is not persisted and disappears from projects list", async () => {
    const storage = new MemoryStorage()
    const service = new TodoService(storage)
    const meta = { projectName: "proj", projectDirectory: "/tmp/proj" }

    await service.readBoard("p_empty", meta)
    expect(await storage.get("board:p_empty")).toBeUndefined()
    expect(await service.listProjects()).toEqual([])

    await service.mutate("p_empty", meta, (board, now) => createTask(board, { dueDate: "", description: "Test details", title: "One" }, "user", now))
    expect(await storage.get("board:p_empty")).toBeDefined()

    await service.mutate("p_empty", meta, (board, now) => {
      startTask(board, "1", "ses_1", "agent", now)
      submitTask(board, "1", null, "ses_1", "agent", now)
      board.tasks = []
      return null
    })
    expect(await storage.get("board:p_empty")).toBeUndefined()
    expect(await service.listProjects()).toEqual([])
  })

  test("mutations emit change events with the project id", async () => {
    const storage = new MemoryStorage()
    const events: string[] = []
    const service = new TodoService(storage, (projectId) => {
      events.push(projectId)
    })
    await service.mutate("p2", undefined, (board, now) => createTask(board, { dueDate: "", description: "Test details", title: "Evented" }, "user", now))
    expect(events).toEqual(["p2"])
  })
})
