import {
  nextTask,
  sortTasks,
  type ActivityEntry,
  type Board,
  type Priority,
  type Status,
  type Subtask,
  type SubtaskKind,
  type Task,
} from "./board.ts"

function priorityLabel(priority: Priority): string {
  return priority
}

function subtaskKindLabel(kind: SubtaskKind): string {
  return kind === "fix" ? "fix" : "task"
}

export function taskHeading(task: Task): string {
  if (task.title.trim()) return task.title.trim()
  const firstLine = task.description.split(/\r?\n/).find((line) => line.trim()) ?? ""
  return firstLine.trim() || "(no title)"
}

export function formatTaskLine(task: Task, options?: { includeStatus?: boolean }): string {
  const total = task.subtasks.length
  const done = task.subtasks.filter((subtask) => subtask.status === "done").length
  const parts = [
    `[${task.id}]`,
    taskHeading(task),
    `priority=${priorityLabel(task.priority)}`,
  ]
  if (options?.includeStatus !== false) parts.push(`status=${task.status}`)
  parts.push(`due=${task.dueDate ?? "none"}`)
  if (total > 0) parts.push(`subtasks=${done}/${total}`)
  return `${parts.join(" | ")}`
}

export function formatSubtaskLine(subtask: Subtask): string {
  return `[${subtask.id}] ${subtask.title} | kind=${subtaskKindLabel(subtask.kind)} | status=${subtask.status}`
}

export function formatTaskDetails(task: Task): string {
  const lines: string[] = []
  lines.push(`${task.id}: ${taskHeading(task)}`)
  lines.push(
    `Status: ${task.status} | Priority: ${task.priority} | Due: ${task.dueDate ?? "none"} | Subtasks: ${
      task.subtasks.filter((s) => s.status === "done").length
    }/${task.subtasks.length}`,
  )
  if (task.reviewRound > 0) lines.push(`Review round: ${task.reviewRound}`)
  if (task.description) {
    lines.push("Description:")
    lines.push(task.description)
  }
  if (task.subtasks.length > 0) {
    lines.push("Subtasks/fixes:")
    for (const subtask of task.subtasks) lines.push(`  - ${formatSubtaskLine(subtask)}`)
  } else {
    lines.push("Subtasks/fixes: none")
  }
  const recent = task.activity.slice(-6)
  if (recent.length > 0) {
    lines.push("Recent activity:")
    for (const entry of recent) lines.push(`  - ${formatActivity(entry)}`)
  }
  return lines.join("\n")
}

function formatActivity(entry: ActivityEntry): string {
  const when = new Date(entry.at).toISOString()
  const who = entry.actor
  switch (entry.kind) {
    case "created":
      return `${when} ${who}: created`
    case "status":
      return `${when} ${who}: status ${entry.from} -> ${entry.to}${entry.note ? ` (${entry.note})` : ""}`
    case "priority":
      return `${when} ${who}: priority ${entry.from} -> ${entry.to}`
    case "due":
      return `${when} ${who}: due ${entry.from ?? "none"} -> ${entry.to ?? "none"}`
    case "updated":
      return `${when} ${who}: updated ${entry.note ?? ""}`.trim()
    case "subtask_added":
      return `${when} ${who}: added subtask ${entry.note ?? ""}`.trim()
    case "subtask_status":
      return `${when} ${who}: subtask ${entry.from} -> ${entry.to} ${entry.note ?? ""}`.trim()
    case "subtask_removed":
      return `${when} ${who}: removed subtask ${entry.note ?? ""}`.trim()
    case "review_requested":
      return `${when} ${who}: changes requested (${entry.note ?? ""})`
    default:
      return `${when} ${who}: ${entry.kind} ${entry.note ?? ""}`.trim()
  }
}

export function formatBoardText(board: Board, projectLabel: string, options?: { includeDone?: boolean }): string {
  const includeDone = options?.includeDone === true
  const tasks = board.tasks.filter((task) => includeDone || task.status !== "done")
  const sorted = sortTasks(tasks)
  const doneCount = board.tasks.filter((task) => task.status === "done").length
  const lines: string[] = []
  lines.push(`Project: ${projectLabel}`)
  lines.push(
    `Ordering: priority (urgent > high > medium > low), then due date (earliest first; tasks without a due date last), then manual order.`,
  )
  if (sorted.length === 0) {
    lines.push(includeDone ? "No tasks." : `No open tasks.${doneCount > 0 ? ` (${doneCount} done)` : ""}`)
    return lines.join("\n")
  }
  lines.push("Tasks:")
  for (const task of sorted) {
    lines.push(`- ${formatTaskLine(task)}`)
    if (task.subtasks.length > 0) {
      for (const subtask of task.subtasks) {
        if (subtask.status === "done" && task.status !== "rework") continue
        lines.push(`    - ${formatSubtaskLine(subtask)}`)
      }
    }
  }
  if (!includeDone && doneCount > 0) lines.push(`Done tasks omitted: ${doneCount}`)
  return lines.join("\n")
}

const WORKFLOW_RULES = [
  "## Todo board workflow (plugin opencode-todo-flow)",
  "- The user keeps a per-project todo board. Tasks below are for this project and are ordered by priority (urgent > high > medium > low), then due date (earliest first; no due last), then manual order.",
  "- When the user asks to work on tasks, do the next task, or pick from the todo list: call todo_next for the top task (or todo_list for everything). Work on one task at a time.",
  "- Starting a task: call todo_start(taskId) before changing code; it moves the task to in_progress. If the task is in rework with open fix subtasks, do NOT call todo_start — take the next open fix with todo_start_subtask(taskId, subtaskId), do that fix, then call todo_complete_subtask(taskId, subtaskId) and move to the next fix. When the last fix/subtask is done, the parent automatically returns to review.",
  "- Finishing a task: after the work is implemented and verified, call todo_submit(taskId, summary) to move the in_progress task to review.",
  "- A task in review is waiting for the user. Never start or rework it on your own. If the user rejects it or lists corrections, call todo_request_changes(taskId, fixes=[...]): the task moves to rework and each entry in fixes becomes a separate fix subtask. Then work the fixes one by one as described above.",
  "- Done requires explicit user approval: call todo_approve(taskId, confirmedByUser=true) ONLY after the user explicitly confirms the work is correct. Never mark a task done otherwise.",
  "- Statuses are: backlog, in_progress, review, rework, done. Priorities are: urgent, high, medium, low. Due dates are YYYY-MM-DD or empty.",
  "- Only change/start tasks when it fits the user's request. Do not interfere with unrelated work. If the user asks from chat to add or edit a task, use todo_create / todo_update / todo_add_subtask.",
  "- Always keep the board accurate: claim before work, submit when finished, never leave a task falsely in_progress.",
].join("\n")

export function buildContextBlock(board: Board, projectLabel: string): string {
  const active = sortTasks(board.tasks.filter((task) => task.status !== "done"))
  if (active.length === 0) return ""
  const MAX_TASKS = 25
  const shown = active.slice(0, MAX_TASKS)
  const lines: string[] = []
  lines.push(WORKFLOW_RULES)
  lines.push("")
  lines.push(`## Current todo board — ${projectLabel}`)
  const counts: Record<Status, number> = { backlog: 0, in_progress: 0, review: 0, rework: 0, done: 0 }
  for (const task of board.tasks) counts[task.status] += 1
  lines.push(
    `Counts: backlog ${counts.backlog}, in_progress ${counts.in_progress}, review ${counts.review}, rework ${counts.rework}, done ${counts.done}.`,
  )
  lines.push("Open tasks (priority order, then due date):")
  for (const task of shown) {
    const due = task.dueDate ? `due ${task.dueDate}` : "no due"
    const subtaskSummary =
      task.subtasks.length > 0
        ? `; subtasks ${task.subtasks.filter((s) => s.status === "done").length}/${task.subtasks.length}`
        : ""
    lines.push(`- ${task.id} [${task.status} | ${task.priority} | ${due}${subtaskSummary}] ${taskHeading(task)}`)
    const openSubs = task.subtasks.filter((subtask) => subtask.status !== "done")
    if (openSubs.length > 0 && (task.status === "rework" || task.status === "in_progress")) {
      for (const subtask of openSubs) {
        lines.push(`    - ${subtask.id} [${subtask.status} | ${subtask.kind}] ${subtask.title}`)
      }
    }
  }
  if (active.length > MAX_TASKS) {
    lines.push(`... and ${active.length - MAX_TASKS} more open tasks. Use todo_list to see all of them.`)
  }
  return lines.join("\n")
}

export function formatNextText(board: Board, projectLabel: string): string {
  const result = nextTask(board)
  if (!result) {
    return `No actionable tasks (backlog, rework or in_progress) in ${projectLabel}. Use todo_list to inspect the board.`
  }
  const lines: string[] = []
  const task = result.task
  if (result.mode === "fix" && result.subtask) {
    const fix = result.subtask
    lines.push(
      `Project: ${projectLabel}\nNext: task ${task.id} "${taskHeading(task)}" is ${task.status} with open fixes. Work on fix ${fix.id} "${fix.title}" next.`,
    )
    lines.push(
      `Call todo_start_subtask(taskId="${task.id}", subtaskId="${fix.id}") before editing code, do only this fix, then call todo_complete_subtask(taskId="${task.id}", subtaskId="${fix.id}").`,
    )
    const remaining = task.subtasks.filter((subtask) => subtask.status !== "done" && subtask.id !== fix.id)
    if (remaining.length > 0) {
      lines.push(`Remaining fixes after this one: ${remaining.map((subtask) => `${subtask.id} ${subtask.title}`).join("; ")}`)
    } else {
      lines.push("This is the last open fix; completing it automatically returns the parent task to review.")
    }
  } else if (result.mode === "resume") {
    lines.push(
      `Project: ${projectLabel}\nTask ${task.id} "${taskHeading(task)}" is already in_progress. Continue it (todo_start is idempotent if you need to claim it again) and call todo_submit(taskId="${task.id}", summary=...) when finished.`,
    )
  } else {
    lines.push(
      `Project: ${projectLabel}\nNext task: ${task.id} "${taskHeading(task)}" (priority ${task.priority}, due ${task.dueDate ?? "none"}, status ${task.status}).`,
    )
    lines.push(
      `Call todo_start(taskId="${task.id}") before editing code, do the work, then call todo_submit(taskId="${task.id}", summary=...).`,
    )
  }
  lines.push("")
  lines.push(formatTaskDetails(task))
  const rest = result.queue.filter((item) => item.id !== task.id).slice(0, 5)
  if (rest.length > 0) {
    lines.push("")
    lines.push("Next in queue:")
    for (const item of rest) lines.push(`- ${formatTaskLine(item)}`)
  }
  return lines.join("\n")
}
