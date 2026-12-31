import { basename } from "node:path"
import { Plugin } from "@opencode/plugin"
import {
  addSubtask,
  approveTask,
  completeSubtask,
  createTask,
  deleteSubtask,
  deleteTask,
  normalizeTaskId,
  requestChanges,
  requireTask,
  startSubtask,
  startTask,
  submitTask,
  TodoError,
  updateSubtask,
  updateTask,
  type Board,
} from "./board.ts"
import {
  buildContextBlock,
  formatBoardText,
  formatNextText,
  formatTaskDetails,
  taskHeading,
} from "./format.ts"
import { TodoRpc } from "./rpc.ts"
import { TodoService } from "./service.ts"

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

interface SessionScope {
  projectId: string
  directory: string
  name: string
}

function projectMeta(scope: SessionScope): { projectName: string; projectDirectory: string } {
  return {
    projectName: scope.name,
    projectDirectory: scope.directory,
  }
}

function projectLabel(scope: SessionScope): string {
  if (scope.name && scope.directory && scope.name !== scope.directory) {
    return `${scope.name} (${scope.directory})`
  }
  return scope.directory || scope.name || scope.projectId
}

function requireProjectId(value: unknown): string {
  if (typeof value !== "string" || value.trim() === "") throw new TodoError("projectId is required.")
  return value.trim()
}

export default Plugin.define({
  id: "opencode-todo-flow",
  async setup(ctx) {
    let rpcRegistration: any = null

    const service = new TodoService(
      {
        get: (key) => ctx.storage.get(key) as Promise<unknown>,
        set: (key, value) => ctx.storage.set(key, value as any),
        remove: (key) => ctx.storage.remove(key),
        scan: (options) => ctx.storage.scan(options) as any,
      },
      async (projectId) => {
        if (!rpcRegistration || !rpcRegistration.events) return
        await rpcRegistration.events.emit("changed", { projectId })
      },
    )

    async function resolveSessionScope(sessionID: string): Promise<SessionScope> {
      let info: any = null
      try {
        info = await ctx.session.get({ sessionID } as any)
      } catch {
        info = null
      }
      const directory =
        typeof info?.location?.directory === "string"
          ? info.location.directory
          : typeof info?.directory === "string"
            ? info.directory
            : ""
      const projectId =
        typeof info?.projectID === "string" && info.projectID
          ? info.projectID
          : directory
            ? `dir:${directory}`
            : "unknown"
      const name = directory ? basename(directory) || directory : projectId
      return { projectId, directory, name }
    }

    async function readForSession(sessionID: string): Promise<{ scope: SessionScope; board: Board }> {
      const scope = await resolveSessionScope(sessionID)
      const board = await service.readBoard(scope.projectId, projectMeta(scope))
      return { scope, board }
    }

    async function mutateForSession<T>(
      sessionID: string,
      fn: (board: Board, now: number) => T,
    ): Promise<{ scope: SessionScope; board: Board; result: T }> {
      const scope = await resolveSessionScope(sessionID)
      const out = await service.mutate(scope.projectId, projectMeta(scope), fn)
      return { scope, board: out.board, result: out.result }
    }

    async function runTool(fn: () => Promise<string>): Promise<{ content: string }> {
      try {
        return { content: await fn() }
      } catch (error) {
        return { content: `Error: ${message(error)}` }
      }
    }

    async function rpcMutate(
      input: unknown,
      fn: (board: Board, now: number) => void,
    ): Promise<{ ok: boolean; error?: string; board?: Board }> {
      const data = (input && typeof input === "object" ? input : {}) as Record<string, any>
      try {
        const projectId = requireProjectId(data.projectId)
        const meta = {
          projectName: typeof data.projectName === "string" ? data.projectName : undefined,
          projectDirectory: typeof data.projectDirectory === "string" ? data.projectDirectory : undefined,
        }
        const { board } = await service.mutate(projectId, meta, fn)
        return { ok: true, board }
      } catch (error) {
        return { ok: false, error: message(error) }
      }
    }

    const registration = await ctx.rpc.register(TodoRpc, {
      projects: async () => ({ projects: await service.listProjects() }),
      board: async (input) => {
        const data = (input && typeof input === "object" ? input : {}) as Record<string, any>
        try {
          const projectId = requireProjectId(data.projectId)
          const board = await service.readBoard(projectId, {
            projectName: typeof data.projectName === "string" ? data.projectName : undefined,
            projectDirectory: typeof data.projectDirectory === "string" ? data.projectDirectory : undefined,
          })
          return { board }
        } catch (error) {
          return { error: message(error) }
        }
      },
      createTask: async (input) =>
        rpcMutate(input, (board, now) => {
          createTask(board, input as any, "user", now)
        }),
      updateTask: async (input) =>
        rpcMutate(input, (board, now) => {
          const data = input as any
          const id = normalizeTaskId(data.id)
          updateTask(
            board,
            id,
            {
              title: data.title,
              description: data.description,
              priority: data.priority,
              dueDate: data.dueDate,
              status: data.status,
            },
            "user",
            now,
          )
        }),
      deleteTask: async (input) =>
        rpcMutate(input, (board, now) => {
          const data = input as any
          deleteTask(board, data.id, now)
        }),
      addSubtask: async (input) =>
        rpcMutate(input, (board, now) => {
          const data = input as any
          addSubtask(
            board,
            data.taskId,
            { title: data.title, kind: data.kind },
            "user",
            now,
          )
        }),
      updateSubtask: async (input) =>
        rpcMutate(input, (board, now) => {
          const data = input as any
          updateSubtask(
            board,
            data.taskId,
            data.subtaskId,
            { title: data.title, kind: data.kind, status: data.status },
            "user",
            now,
          )
        }),
      deleteSubtask: async (input) =>
        rpcMutate(input, (board, now) => {
          const data = input as any
          deleteSubtask(board, data.taskId, data.subtaskId, "user", now)
        }),
      requestChanges: async (input) =>
        rpcMutate(input, (board, now) => {
          const data = input as any
          requestChanges(board, data.taskId, data.fixes, "user", now)
        }),
    })
    rpcRegistration = registration

    await ctx.tool.transform((editor) => {
      editor.namespace({
        name: "todo",
        description:
          "Project todo board (opencode-todo-flow): list tasks, pick the next task by priority and due date, claim work, submit for review, request rework fixes and approve done.",
      })

      editor.add({
        name: "list",
        description:
          "List todo tasks for the current project, ordered by priority (urgent > high > medium > low) then due date (earliest first). Use before deciding what to do or when the user asks about the todo list.",
        input: {
          type: "object",
          properties: {
            includeDone: { type: "boolean", description: "Include done tasks too (default false)." },
          },
          additionalProperties: false,
        },
        execute: async (input, context) =>
          runTool(async () => {
            const data = (input ?? {}) as any
            const { scope, board } = await readForSession(context.sessionID)
            return formatBoardText(board, projectLabel(scope), { includeDone: data.includeDone === true })
          }),
      })

      editor.add({
        name: "next",
        description:
          "Pick the single next task to work on for the current project. Continues an in_progress task first; otherwise returns the highest-priority task with the earliest due date among backlog/rework tasks (if a rework task has open fixes, returns the next fix). Call this when the user says to do the next task or work on the todo list.",
        input: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
        execute: async (_input, context) =>
          runTool(async () => {
            const { scope, board } = await readForSession(context.sessionID)
            return formatNextText(board, projectLabel(scope))
          }),
      })

      editor.add({
        name: "get",
        description: "Show a task with its full description, subtasks/fixes and recent activity. Task ids are plain local project numbers like 3; subtask ids look like 3.1. Old T-3 inputs are still accepted.",
        input: {
          type: "object",
          properties: {
            taskId: { type: "string", description: "Local project task number, e.g. 3." },
          },
          required: ["taskId"],
          additionalProperties: false,
        },
        execute: async (input, context) =>
          runTool(async () => {
            const data = input as any
            const { scope, board } = await readForSession(context.sessionID)
            const task = requireTask(board, data.taskId)
            return `Project: ${projectLabel(scope)}\n${formatTaskDetails(task)}`
          }),
      })

      editor.add({
        name: "create",
        description:
          "Create a new todo task in the current project. Only use when the user asks to add a task from chat. description is required; title is optional (leave empty when the user's text is enough as the description). Priority defaults to medium; status is backlog (default) or in_progress; dueDate is YYYY-MM-DD, empty for none, or omitted to default to today.",
        input: {
          type: "object",
          properties: {
            title: { type: "string", description: "Optional short title. May be omitted or empty; description is the main content." },
            description: { type: "string", description: "Required task description: what needs to be done." },
            priority: { type: "string", enum: ["urgent", "high", "medium", "low"] },
            dueDate: { type: "string", description: "Due date YYYY-MM-DD; empty string for none; omit to default to today." },
            status: { type: "string", enum: ["backlog", "in_progress"], description: "New tasks can start in backlog (default) or in_progress." },
          },
          required: ["description"],
          additionalProperties: false,
        },
        execute: async (input, context) =>
          runTool(async () => {
            const data = input as any
            const { scope, board, result } = await mutateForSession(context.sessionID, (draft, now) =>
              createTask(
                draft,
                {
                  title: data.title,
                  description: data.description,
                  priority: data.priority,
                  dueDate: data.dueDate,
                  status: data.status,
                },
                "agent",
                now,
              ),
            )
            return `Created ${result.id} in ${projectLabel(scope)}.\n\n${formatTaskDetails(result)}\n\nBoard now:\n${formatBoardText(board, projectLabel(scope))}`
          }),
      })

      editor.add({
        name: "update",
        description:
          "Edit a task's title, description, priority, due date or manually override its status when the user asks. To finish normal work use todo_submit; to approve done use todo_approve (status=done is refused here).",
        input: {
          type: "object",
          properties: {
            taskId: { type: "string" },
            title: { type: "string", description: "Optional; may be empty." },
            description: { type: "string", description: "Required main content; must stay non-empty." },
            priority: { type: "string", enum: ["urgent", "high", "medium", "low"] },
            dueDate: { type: "string", description: "YYYY-MM-DD or empty string to clear." },
            status: { type: "string", enum: ["backlog", "in_progress", "review", "rework", "done"] },
          },
          required: ["taskId"],
          additionalProperties: false,
        },
        execute: async (input, context) =>
          runTool(async () => {
            const data = input as any
            if (data.status === "done") {
              throw new TodoError(
                "Use todo_approve(taskId, confirmedByUser=true) to move a task to done, only after the user explicitly approved the work.",
              )
            }
            const { result } = await mutateForSession(context.sessionID, (draft, now) =>
              updateTask(
                draft,
                data.taskId,
                {
                  title: data.title,
                  description: data.description,
                  priority: data.priority,
                  dueDate: data.dueDate,
                  status: data.status,
                },
                "agent",
                now,
              ),
            )
            return formatTaskDetails(result)
          }),
      })

      editor.add({
        name: "start",
        description:
          "Claim a backlog or rework task and move it to in_progress. Call before editing code for a task. If the task is in rework with open fixes, this refuses and tells you the next fix id — use todo_start_subtask for fixes instead. Idempotent if already in_progress.",
        input: {
          type: "object",
          properties: {
            taskId: { type: "string" },
          },
          required: ["taskId"],
          additionalProperties: false,
        },
        execute: async (input, context) =>
          runTool(async () => {
            const data = input as any
            const { result } = await mutateForSession(context.sessionID, (draft, now) =>
              startTask(draft, data.taskId, context.sessionID, "agent", now),
            )
            if (result.already) {
              return `Task ${result.task.id} is already in_progress.\n\n${formatTaskDetails(result.task)}`
            }
            return `Started ${result.task.id} — status is now in_progress. Work on it, then call todo_submit when finished.\n\n${formatTaskDetails(result.task)}`
          }),
      })

      editor.add({
        name: "submit",
        description:
          "Move an in_progress task to review after the work is done and verified. Requires all subtasks/fixes to be done. Optional summary is stored in the activity log.",
        input: {
          type: "object",
          properties: {
            taskId: { type: "string" },
            summary: { type: "string", description: "Short summary of what was delivered." },
          },
          required: ["taskId"],
          additionalProperties: false,
        },
        execute: async (input, context) =>
          runTool(async () => {
            const data = input as any
            const { result } = await mutateForSession(context.sessionID, (draft, now) =>
              submitTask(
                draft,
                data.taskId,
                typeof data.summary === "string" ? data.summary : null,
                context.sessionID,
                "agent",
                now,
              ),
            )
            if (result.already) return `Task ${result.task.id} is already on review.`
            return `Task ${result.task.id} is now on review, waiting for the user.\n\n${formatTaskDetails(result.task)}`
          }),
      })

      editor.add({
        name: "request_changes",
        description:
          "Move a task to rework and create one fix subtask per entry in fixes. Use when the user rejects a task or lists corrections (or asks to reopen a done task). Then work the fixes one by one with todo_start_subtask / todo_complete_subtask.",
        input: {
          type: "object",
          properties: {
            taskId: { type: "string" },
            fixes: {
              type: "array",
              items: { type: "string" },
              description: "List of concrete fixes; each becomes a separate fix subtask.",
            },
          },
          required: ["taskId", "fixes"],
          additionalProperties: false,
        },
        execute: async (input, context) =>
          runTool(async () => {
            const data = input as any
            const { result } = await mutateForSession(context.sessionID, (draft, now) =>
              requestChanges(draft, data.taskId, data.fixes, "agent", now),
            )
            const added = result.added.map((subtask: any) => subtask.id).join(", ")
            return `Task ${result.task.id} is now in rework with ${result.added.length} fix(es): ${added}. Work them one by one with todo_start_subtask / todo_complete_subtask; the task returns to review automatically when every fix is done.`
          }),
      })

      editor.add({
        name: "start_subtask",
        description:
          "Move one subtask or fix of a task to in_progress before working on it. Use for rework fixes (one fix at a time) and other subtasks.",
        input: {
          type: "object",
          properties: {
            taskId: { type: "string" },
            subtaskId: { type: "string", description: "Subtask id such as 3.1." },
          },
          required: ["taskId", "subtaskId"],
          additionalProperties: false,
        },
        execute: async (input, context) =>
          runTool(async () => {
            const data = input as any
            const { result } = await mutateForSession(context.sessionID, (draft, now) =>
              startSubtask(draft, data.taskId, data.subtaskId, context.sessionID, "agent", now),
            )
            if (result.already) {
              return `Subtask ${result.subtask.id} "${result.subtask.title}" is already in_progress.`
            }
            return `Started subtask ${result.subtask.id} "${result.subtask.title}" — in_progress. Do it, then call todo_complete_subtask.\n\n${formatTaskDetails(result.task)}`
          }),
      })

      editor.add({
        name: "complete_subtask",
        description:
          "Mark one subtask/fix of a task as done. When all subtasks/fixes of a rework task are done, the parent task automatically moves back to review. Then take the next open fix if any, otherwise wait for the user's review.",
        input: {
          type: "object",
          properties: {
            taskId: { type: "string" },
            subtaskId: { type: "string" },
          },
          required: ["taskId", "subtaskId"],
          additionalProperties: false,
        },
        execute: async (input, context) =>
          runTool(async () => {
            const data = input as any
            const { result } = await mutateForSession(context.sessionID, (draft, now) =>
              completeSubtask(draft, data.taskId, data.subtaskId, "agent", now),
            )
            if (result.already) return `Subtask ${result.subtask.id} is already done.`
            const next = result.task.subtasks.find((subtask: any) => subtask.status !== "done")
            let extra = ""
            if (result.parentMovedToReview) {
              extra = ` All subtasks are done: task ${result.task.id} automatically returned to review. Wait for the user's review.`
            } else if (next) {
              extra = ` Next open subtask: ${next.id} "${next.title}" (call todo_start_subtask for it).`
            }
            return `Completed subtask ${result.subtask.id} "${result.subtask.title}".${extra}\n\n${formatTaskDetails(result.task)}`
          }),
      })

      editor.add({
        name: "add_subtask",
        description:
          "Add a subtask or fix to a task. kind=fix is a review correction; kind=task is an ordinary subtask (default). Adding an open subtask to a task in review/done reopens it (rework for fixes, in_progress for tasks).",
        input: {
          type: "object",
          properties: {
            taskId: { type: "string" },
            title: { type: "string" },
            kind: { type: "string", enum: ["task", "fix"] },
          },
          required: ["taskId", "title"],
          additionalProperties: false,
        },
        execute: async (input, context) =>
          runTool(async () => {
            const data = input as any
            const { result } = await mutateForSession(context.sessionID, (draft, now) =>
              addSubtask(
                draft,
                data.taskId,
                { title: data.title, kind: data.kind ?? "task" },
                "agent",
                now,
              ),
            )
            return `Added subtask ${result.id} "${result.title}" (kind=${result.kind}, status=${result.status}).`
          }),
      })

      editor.add({
        name: "approve",
        description:
          "Move a task from review to done. ONLY call with confirmedByUser=true after the user explicitly says the work is correct/approved in the conversation. Never call otherwise.",
        input: {
          type: "object",
          properties: {
            taskId: { type: "string" },
            confirmedByUser: {
              type: "boolean",
              description: "True only if the user explicitly confirmed the work is correct/approved.",
            },
          },
          required: ["taskId", "confirmedByUser"],
          additionalProperties: false,
        },
        execute: async (input, context) =>
          runTool(async () => {
            const data = input as any
            if (data.confirmedByUser !== true) {
              throw new TodoError(
                "confirmedByUser must be true. Only move a task to done after the user explicitly says the work is correct.",
              )
            }
            const { result } = await mutateForSession(context.sessionID, (draft, now) =>
              approveTask(draft, data.taskId, "agent", now),
            )
            return `Task ${result.task.id} "${taskHeading(result.task)}" is now done.`
          }),
      })
    })

    await ctx.session.hook("context", async (event) => {
      try {
        const info: any = await ctx.session.get({ sessionID: event.sessionID } as any)
        if (info?.parentID) return
        const directory =
          typeof info?.location?.directory === "string"
            ? info.location.directory
            : typeof info?.directory === "string"
              ? info.directory
              : ""
        const projectId =
          typeof info?.projectID === "string" && info.projectID
            ? info.projectID
            : directory
              ? `dir:${directory}`
              : "unknown"
        const name = directory ? basename(directory) || directory : projectId
        const label = directory && name !== directory ? `${name} (${directory})` : directory || projectId
        const board = await service.readBoard(projectId)
        const block = buildContextBlock(board, label)
        if (block) event.system.push({ type: "text", text: block })
      } catch {
        // Context injection is best-effort and must never break model calls.
      }
    })
  },
})
