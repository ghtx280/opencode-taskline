import { describe, expect, test } from "bun:test"
import {
  addSubtask,
  approveTask,
  completeSubtask,
  createEmptyBoard,
  createTask,
  deleteSubtask,
  deleteTask,
  nextTask,
  normalizeBoard,
  normalizeDueDate,
  normalizeSubtaskId,
  normalizeTaskId,
  requestChanges,
  requireTask,
  sortTasks,
  startSubtask,
  startTask,
  submitTask,
  TodoError,
  updateSubtask,
  updateTask,
} from "../src/board.ts"
import { buildContextBlock, formatBoardText, formatNextText } from "../src/format.ts"

describe("board tasks", () => {
  test("creates tasks with sequential ids and defaults", () => {
    const board = createEmptyBoard("p1")
    const a = createTask(board, { dueDate: "", description: "Test details", title: "  First task  " }, "user", 1000)
    const b = createTask(board, { description: "Test details", title: "Second", priority: "urgent", dueDate: "2026-01-05" }, "agent", 2000)
    expect(a.id).toBe("1")
    expect(a.title).toBe("First task")
    expect(a.status).toBe("backlog")
    expect(a.priority).toBe("medium")
    expect(a.dueDate).toBeNull()
    expect(b.id).toBe("2")
    expect(board.nextTaskNumber).toBe(3)
    expect(b.activity[0]?.kind).toBe("created")
  })

  test("validates due dates", () => {
    expect(normalizeDueDate("")).toBeNull()
    expect(normalizeDueDate("2026-02-28")).toBe("2026-02-28")
    expect(() => normalizeDueDate("2026-02-31")).toThrow(TodoError)
    expect(() => normalizeDueDate("28.02.2026")).toThrow(TodoError)
  })

  test("sorts by priority then due date then manual order", () => {
    const board = createEmptyBoard("p1")
    const low = createTask(board, { description: "Test details", title: "low", priority: "low", dueDate: "2026-01-01" }, "user", 1)
    const highLate = createTask(board, { description: "Test details", title: "high late", priority: "high", dueDate: "2026-02-01" }, "user", 2)
    const highNoDue = createTask(board, { dueDate: "", description: "Test details", title: "high none", priority: "high" }, "user", 3)
    const highSoon = createTask(board, { description: "Test details", title: "high soon", priority: "high", dueDate: "2026-01-10" }, "user", 4)
    const urgent = createTask(board, { description: "Test details", title: "urgent", priority: "urgent", dueDate: "2026-03-01" }, "user", 5)
    expect(sortTasks(board.tasks).map((t) => t.id)).toEqual([urgent.id, highSoon.id, highLate.id, highNoDue.id, low.id])
  })

  test("update changes status, priority and due with activity", () => {
    const board = createEmptyBoard("p1")
    const task = createTask(board, { dueDate: "", description: "Test details", title: "Task" }, "user", 10)
    updateTask(board, task.id, { status: "in_progress", priority: "urgent", dueDate: "2026-01-03" }, "user", 20)
    expect(task.status).toBe("in_progress")
    expect(task.priority).toBe("urgent")
    expect(task.dueDate).toBe("2026-01-03")
    expect(task.activity.some((entry) => entry.kind === "priority" && entry.to === "urgent")).toBe(true)
    expect(task.activity.some((entry) => entry.kind === "status" && entry.to === "in_progress")).toBe(true)
    updateTask(board, "1", { dueDate: "" }, "user", 30)
    expect(task.dueDate).toBeNull()
  })

  test("deleteTask removes a task", () => {
    const board = createEmptyBoard("p1")
    const task = createTask(board, { dueDate: "", description: "Test details", title: "Task" }, "user", 10)
    deleteTask(board, task.id, 20)
    expect(board.tasks).toHaveLength(0)
  })

  test("description is required, title is optional and initial status is supported", () => {
    const board = createEmptyBoard("p1")
    expect(() => createTask(board, { title: "Only title" }, "user", 1)).toThrow(TodoError)
    const task = createTask(board, { dueDate: "", description: "  Only description  " }, "user", 2)
    expect(task.id).toBe("1")
    expect(task.title).toBe("")
    expect(task.description).toBe("Only description")
    expect(task.status).toBe("backlog")
    expect(task.priority).toBe("medium")
    const started = createTask(board, { dueDate: "", description: "Already in progress", status: "in_progress", title: "" }, "user", 3)
    expect(started.status).toBe("in_progress")
    expect(started.startedAt).toBe(3)
    expect(started.title).toBe("")
    expect(() => createTask(board, { dueDate: "", description: "Done already", status: "done" }, "user", 4)).toThrow(TodoError)
    expect(() => createTask(board, { dueDate: "", description: "Review already", status: "review" }, "user", 4)).toThrow(TodoError)
    expect(() => updateTask(board, task.id, { description: "   " }, "user", 4)).toThrow(TodoError)
    updateTask(board, task.id, { title: "   " }, "user", 5)
    expect(task.title).toBe("")
  })

  test("task ids are local numbers without T- prefix, with legacy migration", () => {
    const board = createEmptyBoard("p1")
    const first = createTask(board, { dueDate: "", description: "First" }, "user", 1)
    const second = createTask(board, { dueDate: "", description: "Second" }, "user", 2)
    expect(first.id).toBe("1")
    expect(second.id).toBe("2")
    const sub = addSubtask(board, first.id, { title: "Part" }, "user", 3)
    expect(sub.id).toBe("1.1")
    // legacy T- input still resolves to the numeric id
    expect(requireTask(board, "T-1").id).toBe("1")
    expect(normalizeTaskId("T-12")).toBe("12")
    expect(normalizeSubtaskId("T-12.3")).toBe("12.3")
    const migrated = normalizeBoard(
      {
        version: 1,
        projectId: "p1",
        nextTaskNumber: 8,
        tasks: [
          {
            id: "T-7",
            title: "Old task",
            description: "Old description",
            status: "backlog",
            priority: "medium",
            subtasks: [{ id: "T-7.2", title: "Old sub", kind: "fix", status: "backlog" }],
            activity: [{ at: 1, actor: "user", kind: "subtask_added", note: "T-7.2 Old sub" }],
          },
        ],
      },
      "p1",
    )
    expect(migrated.tasks[0]?.id).toBe("7")
    expect(migrated.tasks[0]?.subtasks[0]?.id).toBe("7.2")
    expect(migrated.tasks[0]?.activity[0]?.note).toBe("7.2 Old sub")
    expect(migrated.nextTaskNumber).toBe(8)
  })

  test("due date defaults to today when omitted, and can still be cleared", () => {
    const board = createEmptyBoard("p1")
    const fixed = new Date(2026, 11, 31, 12, 0, 0).getTime()
    const withDefault = createTask(board, { description: "Default due" }, "user", fixed)
    expect(withDefault.dueDate).toBe("2026-12-31")
    const cleared = createTask(board, { description: "No due", dueDate: "" }, "user", fixed)
    expect(cleared.dueDate).toBeNull()
    const explicit = createTask(board, { description: "Explicit", dueDate: "2027-01-15" }, "user", fixed)
    expect(explicit.dueDate).toBe("2027-01-15")
  })

  test("formatting uses the description when title is empty", () => {
    const board = createEmptyBoard("p1")
    const task = createTask(board, { dueDate: "", description: "First line of description\nSecond line" }, "user", 1)
    expect(formatBoardText(board, "proj")).toContain("First line of description")
    expect(formatNextText(board, "proj")).toContain('Next task: 1 "First line of description"')
    expect(task.title).toBe("")
  })
})

describe("workflow", () => {
  test("backlog -> in_progress -> review -> done with approval only on review", () => {
    const board = createEmptyBoard("p1")
    const task = createTask(board, { dueDate: "", description: "Test details", title: "Implement feature", priority: "high" }, "user", 10)
    expect(() => approveTask(board, task.id, "agent", 15)).toThrow(TodoError)
    expect(startTask(board, task.id, "ses_1", "agent", 20).task.status).toBe("in_progress")
    expect(startTask(board, task.id, "ses_1", "agent", 21).already).toBe(true)
    expect(submitTask(board, task.id, "done work", "ses_1", "agent", 30).task.status).toBe("review")
    expect(submitTask(board, task.id, null, "ses_1", "agent", 31).already).toBe(true)
    expect(() => startTask(board, task.id, "ses_1", "agent", 32)).toThrow(TodoError)
    expect(approveTask(board, task.id, "agent", 40).task.status).toBe("done")
    expect(task.completedAt).toBe(40)
  })

  test("rework fixes are done one by one and parent returns to review automatically", () => {
    const board = createEmptyBoard("p1")
    const task = createTask(board, { dueDate: "", description: "Test details", title: "Feature", priority: "high" }, "user", 10)
    startTask(board, task.id, "ses_1", "agent", 20)
    submitTask(board, task.id, "delivered", "ses_1", "agent", 30)
    const changes = requestChanges(board, task.id, ["Fix typo", "Add tests"], "user", 40)
    expect(task.status).toBe("rework")
    expect(changes.added.map((s) => s.id)).toEqual(["1.1", "1.2"])
    expect(changes.added.every((s) => s.kind === "fix" && s.status === "backlog")).toBe(true)
    expect(() => startTask(board, task.id, "ses_1", "agent", 50)).toThrow(/todo_start_subtask/)
    const first = startSubtask(board, task.id, "1.1", "ses_1", "agent", 51)
    expect(first.subtask.status).toBe("in_progress")
    const doneFirst = completeSubtask(board, task.id, "1.1", "agent", 60)
    expect(doneFirst.parentMovedToReview).toBe(false)
    expect(task.status).toBe("rework")
    startSubtask(board, task.id, "1.2", "ses_1", "agent", 61)
    const doneSecond = completeSubtask(board, task.id, "1.2", "agent", 70)
    expect(doneSecond.parentMovedToReview).toBe(true)
    expect(task.status).toBe("review")
    approveTask(board, task.id, "agent", 80)
    expect(task.status).toBe("done")
  })

  test("adding open fix to done/review task reopens as rework; completing it returns to review", () => {
    const board = createEmptyBoard("p1")
    const task = createTask(board, { dueDate: "", description: "Test details", title: "Feature" }, "user", 10)
    startTask(board, task.id, null, "agent", 20)
    submitTask(board, task.id, null, null, "agent", 30)
    approveTask(board, task.id, "agent", 40)
    const fix = addSubtask(board, task.id, { title: "Actually fix edge case", kind: "fix" }, "user", 50)
    expect(task.status).toBe("rework")
    completeSubtask(board, task.id, fix.id, "agent", 60)
    expect(task.status).toBe("review")
    expect(task.completedAt).toBeNull()
  })

  test("adding open ordinary subtask reopens review/done as in_progress", () => {
    const board = createEmptyBoard("p1")
    const task = createTask(board, { dueDate: "", description: "Test details", title: "Feature" }, "user", 10)
    startTask(board, task.id, null, "agent", 20)
    submitTask(board, task.id, null, null, "agent", 30)
    const sub = addSubtask(board, task.id, { title: "More work" }, "user", 40)
    expect(task.status).toBe("in_progress")
    expect(sub.kind).toBe("task")
    expect(() => submitTask(board, task.id, null, null, "agent", 41)).toThrow(/open subtasks/)
    completeSubtask(board, task.id, sub.id, "agent", 50)
    expect(task.status).toBe("in_progress")
    submitTask(board, task.id, null, null, "agent", 51)
    expect(task.status).toBe("review")
  })

  test("reopening a done subtask on done task reopens parent as rework for fixes", () => {
    const board = createEmptyBoard("p1")
    const task = createTask(board, { dueDate: "", description: "Test details", title: "Feature" }, "user", 10)
    const fix = addSubtask(board, task.id, { title: "Fix", kind: "fix" }, "user", 11)
    completeSubtask(board, task.id, fix.id, "agent", 12)
    updateTask(board, task.id, { status: "done" }, "user", 13)
    expect(task.status).toBe("done")
    updateSubtask(board, task.id, fix.id, { status: "backlog" }, "user", 20)
    expect(task.status).toBe("rework")
    updateSubtask(board, task.id, fix.id, { status: "done" }, "user", 30)
    expect(task.status).toBe("review")
  })

  test("deleting last open fix returns rework task to review", () => {
    const board = createEmptyBoard("p1")
    const task = createTask(board, { dueDate: "", description: "Test details", title: "Feature" }, "user", 10)
    startTask(board, task.id, null, "agent", 20)
    submitTask(board, task.id, null, null, "agent", 30)
    const changes = requestChanges(board, task.id, ["Fix A"], "user", 40)
    expect(task.status).toBe("rework")
    const removed = deleteSubtask(board, task.id, changes.added[0]!.id, "user", 50)
    expect(removed.parentMovedToReview).toBe(true)
    expect(task.status).toBe("review")
  })
})

describe("next task selection", () => {
  test("continues in_progress first, else picks highest priority earliest due", () => {
    const board = createEmptyBoard("p1")
    const a = createTask(board, { description: "Test details", title: "Low later", priority: "low", dueDate: "2026-02-01" }, "user", 1)
    const b = createTask(board, { description: "Test details", title: "High sooner", priority: "high", dueDate: "2026-01-10" }, "user", 2)
    const c = createTask(board, { description: "Test details", title: "High later", priority: "high", dueDate: "2026-01-20" }, "user", 3)
    expect(nextTask(board)?.task.id).toBe(b.id)
    updateTask(board, a.id, { status: "in_progress" }, "user", 4)
    expect(nextTask(board)?.task.id).toBe(a.id)
    expect(nextTask(board)?.mode).toBe("resume")
    updateTask(board, a.id, { status: "done" }, "user", 5)
    expect(nextTask(board)?.task.id).toBe(b.id)
    expect(nextTask(board)?.queue.map((t) => t.id)).toEqual([b.id, c.id])
  })

  test("rework with open fixes returns fix mode", () => {
    const board = createEmptyBoard("p1")
    const task = createTask(board, { dueDate: "", description: "Test details", title: "Feature", priority: "urgent" }, "user", 10)
    startTask(board, task.id, null, "agent", 20)
    submitTask(board, task.id, null, null, "agent", 30)
    requestChanges(board, task.id, ["Fix A", "Fix B"], "user", 40)
    const next = nextTask(board)
    expect(next?.task.id).toBe(task.id)
    expect(next?.mode).toBe("fix")
    expect(next?.subtask?.id).toBe("1.1")
  })
})

describe("formatting", () => {
  test("context block is empty for empty board and ordered otherwise", () => {
    const board = createEmptyBoard("p1")
    expect(buildContextBlock(board, "proj")).toBe("")
    const low = createTask(board, { description: "Test details", title: "Later", priority: "low", dueDate: "2026-03-01" }, "user", 1)
    const high = createTask(board, { description: "Test details", title: "Soon", priority: "high", dueDate: "2026-01-01" }, "user", 2)
    const block = buildContextBlock(board, "proj")
    expect(block).toContain("Todo board workflow")
    expect(block.indexOf("2")).toBeLessThan(block.indexOf("1"))
    expect(block).toContain("2 [backlog | high | due 2026-01-01] Soon")
    expect(formatBoardText(board, "proj")).toContain("priority")
    expect(formatNextText(board, "proj")).toContain('Next task: 2')
    expect(low.id).toBe("1")
  })
})
