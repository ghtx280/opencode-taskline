import plugin from "@opencode/plugin"
import ui from "@opencode/ui"
import {
  PRIORITIES,
  STATUSES,
  compareTasks,
  type ActivityEntry,
  type Board,
  type Priority,
  type Status,
  type Subtask,
  type SubtaskKind,
  type SubtaskStatus,
  type Task,
} from "../src/board.ts"
import { translate, type MessageKey } from "./i18n.ts"

const RPC_ID = "opencode-taskline"
const DIALOG_ID = "todo"

function t(key: MessageKey, vars?: Record<string, string | number>): string {
  return translate(key, vars)
}

type Screen = "projects" | "board" | "task" | "create"
type ProjectCounts = Record<Status, number>

interface ProjectItem {
  id: string
  name: string
  directory: string
  counts?: ProjectCounts
  openCount?: number
  total?: number
  updatedAt?: number
  activeAt?: number
  sortAt?: number
}

const STATUS_GROUPS: Status[] = ["in_progress", "review", "rework", "backlog", "done"]

const NOTE_KEYS: Record<string, MessageKey> = {
  title: "note.title",
  description: "note.description",
  manual: "note.manual",
  "approved by user": "note.approved by user",
  "all fixes done": "note.all fixes done",
  "changes requested": "note.changes requested",
  "review changes requested": "note.review changes requested",
  "open subtask added": "note.open subtask added",
  "open subtask": "note.open subtask",
  "subtask started": "note.subtask started",
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function pathBase(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, "")
  const index = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"))
  return index >= 0 ? trimmed.slice(index + 1) : trimmed
}

function pad2(value: number): string {
  return value < 10 ? "0" + String(value) : String(value)
}

function todayStr(): string {
  const now = new Date()
  return String(now.getFullYear()) + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate())
}

function addDaysStr(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return String(date.getFullYear()) + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate())
}

function formatDate(value: string): string {
  const parts = value.split("-")
  if (parts.length !== 3) return value
  const month = EN_MONTHS_SHORT[Number(parts[1]) - 1] ?? parts[1]
  return String(Number(parts[2])) + " " + month + " " + parts[0]
}

const EN_MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const EN_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

function taskHeadingText(task: Task): string {
  if (task.title.trim()) return task.title.trim()
  const firstLine = task.description.split(/\r?\n/).find((line) => line.trim()) ?? ""
  return firstLine.trim() || t("untitled")
}

function descriptionPreview(description: string): string {
  const compact = description.replace(/\s+/g, " ").trim()
  return compact.length > 140 ? compact.slice(0, 137) + "…" : compact
}

function monthKeyFromDate(value: string): string {
  return value && /^\d{4}-\d{2}/.test(value) ? value.slice(0, 7) : todayStr().slice(0, 7)
}

function shiftMonth(monthKey: string, delta: number): string {
  const [yearText, monthText] = monthKey.split("-")
  const year = Number(yearText) || new Date().getFullYear()
  const month = Number(monthText) || 1
  const date = new Date(year, month - 1 + delta, 1)
  return String(date.getFullYear()) + "-" + pad2(date.getMonth() + 1)
}

function dateFromParts(year: number, month: number, day: number): string {
  return String(year) + "-" + pad2(month) + "-" + pad2(day)
}

function monthLabel(monthKey: string): string {
  const [yearText, monthText] = monthKey.split("-")
  const year = Number(yearText) || new Date().getFullYear()
  const month = Number(monthText) || 1
  return (EN_MONTHS[month - 1] ?? String(month)) + " " + String(year)
}

function formatActivityTime(at: number): string {
  const date = new Date(at)
  const today = todayStr()
  const day = String(date.getFullYear()) + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate())
  const clock = pad2(date.getHours()) + ":" + pad2(date.getMinutes())
  if (day === today) return clock
  return pad2(date.getDate()) + "." + pad2(date.getMonth() + 1) + " " + clock
}

function statusLabel(value: string | null | undefined): string {
  if (value && (STATUSES as readonly string[]).includes(value)) {
    return t(("status." + value) as MessageKey)
  }
  return value || ""
}

function subtaskStatusLabel(value: string | null | undefined): string {
  if (value === "backlog" || value === "in_progress" || value === "done") {
    return t(("subtaskStatus." + value) as MessageKey)
  }
  return value || ""
}

function priorityLabel(value: string | null | undefined): string {
  if (value && (PRIORITIES as readonly string[]).includes(value)) {
    return t(("priority." + value) as MessageKey)
  }
  return value || ""
}

function kindLabel(kind: SubtaskKind): string {
  return t(kind === "fix" ? "kind.fix" : "kind.task")
}

const ICON = {
  plus: "opencode-taskline:tf-plus",
  calendar: "opencode-taskline:tf-calendar",
  edit: "opencode-taskline:tf-edit",
  trash: "opencode-taskline:tf-trash",
  arrowLeft: "opencode-taskline:tf-arrow-left",
  arrowRight: "opencode-taskline:tf-arrow-right",
}

function mainStatusOptions(): { value: string; label: string; help?: string }[] {
  const helps: Record<string, string> = {
    backlog: "Move this task to Backlog",
    in_progress: "Mark this task as in progress",
    review: "Submit this task for review",
    rework: "Move this task back to rework",
    done: "Mark this task as done",
  }
  return STATUSES.map((value) => ({ value, label: statusLabel(value), help: helps[value] }))
}

function priorityOptions(): { value: string; label: string; help?: string }[] {
  return PRIORITIES.map((value) => ({ value, label: priorityLabel(value), help: "Priority: " + priorityLabel(value) }))
}

function createStatusOptions(): { value: string; label: string; help?: string }[] {
  return mainStatusOptions().filter((option) => option.value === "backlog" || option.value === "in_progress")
}

function kindOptions(): { value: string; label: string; help?: string }[] {
  return [
    { value: "task", label: kindLabel("task"), help: "Ordinary subtask" },
    { value: "fix", label: kindLabel("fix"), help: "Review fix requested after review" },
  ]
}

function priorityChipColors(priority: Priority): { color: SemanticToken; fill: SemanticToken } {
  if (priority === "urgent") return { color: "status-warning", fill: "status-warning-bg" }
  if (priority === "high") return { color: "status-danger", fill: "status-danger-bg" }
  return { color: "text-weak", fill: "surface-1" }
}

function dueChipStyle(
  dueDate: string | null,
  status: Status,
): { label: string; color: SemanticToken; fill: SemanticToken } | null {
  if (!dueDate) return null
  if (status !== "done" && dueDate < todayStr()) {
    return { label: t("overdue") + " · " + formatDate(dueDate), color: "status-danger", fill: "status-danger-bg" }
  }
  if (status !== "done" && dueDate === todayStr()) {
    return {
      label: t("dueToday") + " · " + formatDate(dueDate),
      color: "status-warning",
      fill: "status-warning-bg",
    }
  }
  return { label: t("dueShort", { date: formatDate(dueDate) }), color: "text-weak", fill: "surface-1" }
}

function nextSubtaskStatus(status: SubtaskStatus): SubtaskStatus {
  if (status === "backlog") return "in_progress"
  if (status === "in_progress") return "done"
  return "backlog"
}

function subtaskStatusStyle(status: SubtaskStatus): { color: SemanticToken; fill: SemanticToken } {
  if (status === "in_progress") return { color: "status-info", fill: "status-info-bg" }
  if (status === "done") return { color: "status-success", fill: "status-success-bg" }
  return { color: "text-weak", fill: "surface-1" }
}

function statusDotColor(status: Status): SemanticToken {
  if (status === "in_progress") return "status-info"
  if (status === "review") return "status-warning"
  if (status === "rework") return "status-danger"
  if (status === "done") return "status-success"
  return "text-weaker"
}

function noteLabel(note: string | undefined): string {
  if (!note) return ""
  const key = NOTE_KEYS[note]
  return key ? t(key) : note
}

export default plugin.defineWindow((ctx) => {
  const Server = ctx.GetService("Server")
  const Dialog = ctx.GetService("Dialog")
  const Sessions = ctx.GetService("Sessions")
  const changed = ctx.CreateSignal()

  const searchEditor = ctx.CreateEditor("")
  const taskTitleEditor = ctx.CreateEditor("")
  const taskDescEditor = ctx.CreateEditor("")
  const fixesEditor = ctx.CreateEditor("")
  const newTitleEditor = ctx.CreateEditor("")
  const newDescEditor = ctx.CreateEditor("")
  const newSubtaskEditor = ctx.CreateEditor("")

  let screen: Screen = "projects"
  let selectedProject: ProjectItem | null = null
  let selectedTaskId: string | null = null
  let projects: ProjectItem[] = []
  let projectsLoading = false
  let projectsError = ""
  let projectsAttempt = 0
  let board: Board | null = null
  let boardLoading = false
  let boardError = ""
  let boardAttempt = 0
  let searchText = ""
  let searchTimer: TaskHandle | null = null
  let refreshTimer: TaskHandle | null = null
  let busy = false
  let taskError = ""
  let doneOpen = false
  let showFixes = false
  let subtasksOpen = false
  let activityOpen = false
  let createStatus: Status = "backlog"
  let createPriority: Priority = "medium"
  let createDueDate = todayStr()
  let createCalendarOpen = false
  let createCalMonth = todayStr().slice(0, 7)
  let editingTask = false
  let editStatus: Status = "backlog"
  let editPriority: Priority = "medium"
  let editDueDate = todayStr()
  let taskCalendarOpen = false
  let taskCalMonth = todayStr().slice(0, 7)
  let newSubtaskKind: SubtaskKind = "task"
  let lastTaskUpdatedAt = 0
  let sidebarContribution: Contribution | null = null
  let badgeCount = 0
  let badgeAttempt = 0
  let badgeRefreshTimer: TaskHandle | null = null

  function fire(): void {
    changed.Fire()
  }

  // OpenCode Desktop issue #74815: view.Memo around ui.field must contain every
  // editor's Version() in its memo key, otherwise the dialog field never takes focus
  // or receives keystrokes. Keeping editor versions in the key fixes typing.
  function dialogVersion(): string {
    const editors = [
      searchEditor,
      taskTitleEditor,
      taskDescEditor,
      fixesEditor,
      newTitleEditor,
      newDescEditor,
      newSubtaskEditor,
    ]
    return (
      String(changed.Version()) +
      ":" +
      editors.map((editor) => String(editor.Version())).join(":")
    )
  }

  searchEditor.Changed.Connect(() => {
    if (searchTimer) {
      try {
        searchTimer.cancel()
      } catch {
        // ignore
      }
      searchTimer = null
    }
    searchTimer = task.delay(0.12, () => {
      searchTimer = null
      const next = searchEditor.Text().trim().toLowerCase()
      if (next !== searchText) {
        searchText = next
        fire()
      }
    })
  })

  if (typeof ctx.Disposing?.Connect === "function") {
    ctx.Disposing.Connect(() => {
      for (const handle of [searchTimer, refreshTimer, badgeRefreshTimer]) {
        if (!handle) continue
        try {
          handle.cancel()
        } catch {
          // ignore
        }
      }
      searchTimer = null
      refreshTimer = null
      badgeRefreshTimer = null
    })
  }

  function rpcOutput(res: ServerResponse): Record<string, any> | null {
    const raw = res && res.json && typeof res.json === "object" ? (res.json as Record<string, any>) : null
    if (raw && raw.output && typeof raw.output === "object") return raw.output as Record<string, any>
    return raw
  }

  function rpcError(res: ServerResponse | null | undefined): string {
    let detail = res && res.error ? String(res.error) : ""
    const body = res ? res.json : null
    if (!detail && body && typeof body === "object") {
      const record = body as Record<string, any>
      if (record.message) detail = String(record.message)
      else if (record.error) detail = String(record.error)
    }
    if (!detail && res && res.text) detail = String(res.text).slice(0, 300)
    const status = res && res.status > 0 ? "HTTP " + String(res.status) : ""
    const text = status && detail ? status + ": " + detail : status || detail || t("unknownError")
    if (res && (res.status === 404 || res.status === 405 || res.status === 501)) {
      return text + " — plugin server is unavailable; check that the opencode-taskline plugin is loaded."
    }
    return text
  }

  async function callRpc(method: string, input: Record<string, any>): Promise<Record<string, any>> {
    if (!Server.IsLive()) throw new Error(t("serverUnavailable"))
    const res = await Server.RpcAsync(RPC_ID, method, input)
    const output = res && res.ok ? rpcOutput(res) : null
    if (!res || !res.ok || !output) throw new Error(rpcError(res))
    return output
  }

  function projectMeta(project: ProjectItem): Record<string, string> {
    return {
      projectId: project.id,
      projectName: project.name,
      projectDirectory: project.directory,
    }
  }

  function currentRoutedProjectId(): string | null {
    try {
      const routed: any = Sessions.Routed()
      if (routed && typeof routed.directory === "string" && routed.directory) {
        return typeof routed.projectId === "string" && routed.projectId
          ? routed.projectId
          : "dir:" + routed.directory
      }
    } catch {
      // Home / no routed session: use the total across all projects.
    }
    return null
  }

  function refreshBadge(): void {
    const attempt = ++badgeAttempt
    const projectId = currentRoutedProjectId()
    task.spawn(async () => {
      try {
        if (!Server.IsLive()) return
        const out = await callRpc("projects", {})
        if (attempt !== badgeAttempt) return
        const summaries: any[] = Array.isArray(out.projects) ? out.projects : []
        let next = 0
        for (const summary of summaries) {
          if (projectId && summary?.projectId !== projectId) continue
          const count = summary?.counts?.backlog
          next += typeof count === "number" && Number.isFinite(count) ? count : 0
        }
        if (next !== badgeCount) {
          badgeCount = next
          sidebarContribution?.Refresh()
        }
      } catch {
        // Badge refresh is best-effort; keep the last known count.
      }
    })
  }

  function scheduleBadgeRefresh(): void {
    if (badgeRefreshTimer) {
      try {
        badgeRefreshTimer.cancel()
      } catch {
        // ignore
      }
      badgeRefreshTimer = null
    }
    badgeRefreshTimer = task.delay(0.18, () => {
      badgeRefreshTimer = null
      refreshBadge()
    })
  }

  function mergeProjects(apiProjects: any[], summaries: any[]): ProjectItem[] {
    const map = new Map<string, ProjectItem>()
    for (const raw of apiProjects) {
      if (!raw || typeof raw !== "object") continue
      const id = typeof raw.id === "string" ? raw.id : ""
      if (!id) continue
      const directory =
        typeof raw.canonical === "string"
          ? raw.canonical
          : typeof raw.directory === "string"
            ? raw.directory
            : ""
      const apiName = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : ""
      const time = raw.time && typeof raw.time === "object" ? raw.time : {}
      const activeAt =
        typeof time.active === "number"
          ? time.active
          : typeof time.updated === "number"
            ? time.updated
            : 0
      map.set(id, {
        id,
        name: apiName || pathBase(directory) || id,
        directory,
        activeAt,
        sortAt: activeAt,
      })
    }
    for (const raw of summaries) {
      if (!raw || typeof raw !== "object") continue
      const id = typeof raw.projectId === "string" ? raw.projectId : ""
      if (!id) continue
      const existing = map.get(id)
      const directory =
        typeof raw.directory === "string" && raw.directory
          ? raw.directory
          : existing?.directory ?? ""
      const rawName = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : ""
      const counts =
        raw.counts && typeof raw.counts === "object" ? (raw.counts as ProjectCounts) : existing?.counts
      map.set(id, {
        id,
        name: existing?.name || rawName || pathBase(directory) || id,
        directory,
        counts,
        openCount: typeof raw.openCount === "number" ? raw.openCount : existing?.openCount,
        total: typeof raw.total === "number" ? raw.total : existing?.total,
        updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : existing?.updatedAt,
        activeAt: existing?.activeAt,
        sortAt:
          existing?.sortAt ||
          (typeof raw.updatedAt === "number" ? raw.updatedAt : 0),
      })
    }
    return [...map.values()].sort((a, b) => {
      const timeDiff = (b.sortAt || 0) - (a.sortAt || 0)
      if (timeDiff !== 0) return timeDiff
      return a.name.localeCompare(b.name)
    })
  }

  function loadProjects(quiet = false): void {
    const attempt = ++projectsAttempt
    if (!quiet) projectsLoading = true
    projectsError = ""
    fire()
    task.spawn(async () => {
      let summaries: any[] = []
      let rpcErrorText = ""
      try {
        const out = await callRpc("projects", {})
        summaries = Array.isArray(out.projects) ? out.projects : []
      } catch (error) {
        rpcErrorText = errorText(error)
      }
      let apiProjects: any[] = []
      try {
        const res = await Server.RequestAsync("GET", "/api/project")
        if (res && res.ok) {
          const json = res.json
          if (Array.isArray(json)) apiProjects = json
          else if (json && Array.isArray(json.data)) apiProjects = json.data
          else if (json && Array.isArray(json.projects)) apiProjects = json.projects
        }
      } catch {
        // Project names can still come from stored board metadata.
      }
      if (attempt !== projectsAttempt) return
      const merged = mergeProjects(apiProjects, summaries)
      projects = merged
      projectsLoading = false
      projectsError = merged.length === 0 ? rpcErrorText : ""
      if (selectedProject) {
        const match = merged.find((project) => project.id === selectedProject?.id)
        if (match && (match.name !== selectedProject.name || match.directory !== selectedProject.directory)) {
          selectedProject = { ...selectedProject, name: match.name, directory: match.directory }
        }
      }
      fire()
    })
  }

  function selectedTask(): Task | null {
    if (!board || !selectedTaskId) return null
    return board.tasks.find((task) => task.id === selectedTaskId) ?? null
  }

  function syncEditorsIfTaskChanged(): void {
    if (screen !== "task" || !editingTask) return
    const task = selectedTask()
    if (!task) return
    if (task.updatedAt === lastTaskUpdatedAt) return
    if (!taskTitleEditor.Focused()) taskTitleEditor.SetText(task.title)
    if (!taskDescEditor.Focused()) taskDescEditor.SetText(task.description)
    lastTaskUpdatedAt = task.updatedAt
  }

  function loadBoard(project: ProjectItem, quiet = false): void {
    const attempt = ++boardAttempt
    if (!quiet) boardLoading = true
    boardError = ""
    fire()
    task.spawn(async () => {
      try {
        const out = await callRpc("board", projectMeta(project))
        if (attempt !== boardAttempt) return
        if (out && typeof out.error === "string" && out.error && !out.board) throw new Error(out.error)
        board = out.board as Board
        boardLoading = false
        boardError = ""
        syncEditorsIfTaskChanged()
        fire()
      } catch (error) {
        if (attempt !== boardAttempt) return
        boardLoading = false
        boardError = errorText(error)
        fire()
      }
    })
  }

  function rememberTaskBaseline(): void {
    if (screen !== "task") return
    const task = selectedTask()
    if (task) lastTaskUpdatedAt = task.updatedAt
  }

  function applyMutationBoard(next: Board): void {
    board = next
    boardLoading = false
    boardError = ""
    if (selectedTaskId && !next.tasks.some((task) => task.id === selectedTaskId)) {
      selectedTaskId = null
      editingTask = false
      if (screen === "task") screen = "board"
    }
    rememberTaskBaseline()
    fire()
  }

  async function applyMutation(method: string, input: Record<string, any>): Promise<Board | null> {
    if (busy || !selectedProject) return null
    busy = true
    taskError = ""
    fire()
    try {
      const out = await callRpc(method, { ...input, ...projectMeta(selectedProject) })
      if (!out || out.ok !== true || !out.board) {
        throw new Error(typeof out?.error === "string" && out.error ? out.error : t("unknownError"))
      }
      const next = out.board as Board
      applyMutationBoard(next)
      scheduleBadgeRefresh()
      return next
    } catch (error) {
      taskError = errorText(error)
      return null
    } finally {
      busy = false
      fire()
    }
  }

  function openTodo(): void {
    taskError = ""
    boardError = ""
    searchEditor.SetText("")
    searchText = ""
    let routed: any = null
    try {
      routed = Sessions.Routed()
    } catch {
      routed = null
    }
    if (routed && typeof routed.directory === "string" && routed.directory) {
      const id =
        typeof routed.projectId === "string" && routed.projectId
          ? routed.projectId
          : "dir:" + routed.directory
      selectedProject = {
        id,
        name: pathBase(routed.directory) || id,
        directory: routed.directory,
      }
      screen = "board"
      selectedTaskId = null
      board = null
      boardLoading = true
      Dialog.Open(DIALOG_ID)
      fire()
      loadBoard(selectedProject)
      loadProjects(true)
    } else {
      selectedProject = null
      screen = "projects"
      selectedTaskId = null
      board = null
      boardLoading = false
      Dialog.Open(DIALOG_ID)
      fire()
      loadProjects(false)
    }
  }

  function openProject(project: ProjectItem): void {
    selectedProject = project
    screen = "board"
    selectedTaskId = null
    board = null
    boardLoading = true
    boardError = ""
    taskError = ""
    doneOpen = false
    searchEditor.SetText("")
    searchText = ""
    fire()
    loadBoard(project)
  }

  function backToProjects(): void {
    screen = "projects"
    projectsError = ""
    taskError = ""
    boardError = ""
    fire()
    loadProjects(true)
  }

  function backToBoard(): void {
    screen = "board"
    taskError = ""
    editingTask = false
    taskCalendarOpen = false
    fire()
    if (selectedProject) loadBoard(selectedProject, true)
  }

  function openCreate(): void {
    screen = "create"
    taskError = ""
    createStatus = "backlog"
    createPriority = "medium"
    createDueDate = todayStr()
    createCalendarOpen = false
    createCalMonth = monthKeyFromDate(todayStr())
    newTitleEditor.SetText("")
    newDescEditor.SetText("")
    fire()
  }

  function openTask(taskId: string): void {
    const task = board?.tasks.find((item) => item.id === taskId)
    if (!task) return
    selectedTaskId = task.id
    screen = "task"
    taskError = ""
    showFixes = false
    subtasksOpen = task.subtasks.length > 0
    activityOpen = false
    editingTask = false
    taskCalendarOpen = false
    taskCalMonth = monthKeyFromDate(task.dueDate ?? todayStr())
    editStatus = task.status
    editPriority = task.priority
    editDueDate = task.dueDate ?? ""
    const hasFixSubtasks = task.subtasks.some((subtask) => subtask.kind === "fix")
    const hasTaskSubtasks = task.subtasks.some((subtask) => subtask.kind === "task")
    newSubtaskKind =
      hasFixSubtasks && (!hasTaskSubtasks || task.status === "rework" || task.status === "review") ? "fix" : "task"
    taskTitleEditor.SetText(task.title)
    taskDescEditor.SetText(task.description)
    fixesEditor.SetText("")
    lastTaskUpdatedAt = task.updatedAt
    fire()
  }

  function startEditTask(): void {
    const task = selectedTask()
    if (!task) return
    editingTask = true
    taskError = ""
    taskCalendarOpen = false
    editStatus = task.status
    editPriority = task.priority
    editDueDate = task.dueDate ?? ""
    taskCalMonth = monthKeyFromDate(editDueDate || todayStr())
    taskTitleEditor.SetText(task.title)
    taskDescEditor.SetText(task.description)
    lastTaskUpdatedAt = task.updatedAt
    fire()
  }

  function cancelEditTask(): void {
    editingTask = false
    taskError = ""
    taskCalendarOpen = false
    fire()
  }

  async function createTaskFromDraft(): Promise<void> {
    const description = newDescEditor.Text().trim()
    if (!description) {
      taskError = t("descriptionRequired")
      fire()
      return
    }
    const title = newTitleEditor.Text().trim()
    const next = await applyMutation("createTask", {
      title,
      description,
      priority: createPriority,
      dueDate: createDueDate || todayStr(),
      status: createStatus,
    })
    if (!next) return
    screen = "board"
    taskError = ""
    selectedTaskId = null
    newTitleEditor.SetText("")
    newDescEditor.SetText("")
    createStatus = "backlog"
    createPriority = "medium"
    createDueDate = todayStr()
    createCalendarOpen = false
    fire()
  }

  async function saveTaskDetails(): Promise<void> {
    const task = selectedTask()
    if (!task || !editingTask) return
    const description = taskDescEditor.Text().trim()
    if (!description) {
      taskError = t("descriptionRequired")
      fire()
      return
    }
    const title = taskTitleEditor.Text().trim()
    const next = await applyMutation("updateTask", {
      id: task.id,
      title,
      description,
      status: editStatus,
      priority: editPriority,
      dueDate: editDueDate,
    })
    if (!next) return
    editingTask = false
    taskCalendarOpen = false
    const updated = selectedTask()
    if (updated) {
      taskTitleEditor.SetText(updated.title)
      taskDescEditor.SetText(updated.description)
      editStatus = updated.status
      editPriority = updated.priority
      editDueDate = updated.dueDate ?? ""
    }
    fire()
  }

  async function approveCurrent(): Promise<void> {
    const task = selectedTask()
    if (!task) return
    const next = await applyMutation("updateTask", { id: task.id, status: "done" })
    if (next) {
      showFixes = false
      fire()
    }
  }

  function openFixesComposer(): void {
    showFixes = true
    taskError = ""
    fixesEditor.SetText("")
    fire()
  }

  async function sendFixes(): Promise<void> {
    const task = selectedTask()
    if (!task) return
    const fixes = fixesEditor
      .Text()
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
    if (fixes.length === 0) {
      taskError = t("fixesRequired")
      fire()
      return
    }
    const next = await applyMutation("requestChanges", { taskId: task.id, fixes })
    if (!next) return
    fixesEditor.SetText("")
    showFixes = false
    fire()
  }

  async function addSubtaskFromEditor(): Promise<void> {
    const task = selectedTask()
    if (!task) return
    const title = newSubtaskEditor.Text().trim()
    if (!title) {
      taskError = t("titleRequired")
      fire()
      return
    }
    const next = await applyMutation("addSubtask", {
      taskId: task.id,
      title,
      kind: newSubtaskKind,
    })
    if (!next) return
    newSubtaskEditor.SetText("")
    fire()
  }

  async function changeSubtaskStatus(subtaskId: string, status: SubtaskStatus): Promise<void> {
    const task = selectedTask()
    if (!task) return
    await applyMutation("updateSubtask", { taskId: task.id, subtaskId, status })
  }

  async function deleteSubtaskAction(subtaskId: string): Promise<void> {
    const task = selectedTask()
    if (!task) return
    const subtask = task.subtasks.find((item) => item.id === subtaskId)
    if (!subtask) return
    let confirmed = false
    try {
      confirmed = await Dialog.ConfirmAsync({
        title: t("deleteSubtaskTitle"),
        body: t("deleteSubtaskBody", { id: subtask.id, title: subtask.title }),
        confirmLabel: t("delete"),
        cancelLabel: t("cancel"),
        destructive: true,
      })
    } catch {
      confirmed = false
    }
    if (!confirmed) return
    await applyMutation("deleteSubtask", { taskId: task.id, subtaskId })
  }

  async function deleteCurrentTask(): Promise<void> {
    const task = selectedTask()
    if (!task) return
    let confirmed = false
    try {
      confirmed = await Dialog.ConfirmAsync({
        title: t("deleteTaskTitle"),
        body: t("deleteTaskBody", { id: task.id }),
        confirmLabel: t("delete"),
        cancelLabel: t("cancel"),
        destructive: true,
      })
    } catch {
      confirmed = false
    }
    if (!confirmed) return
    const next = await applyMutation("deleteTask", { id: task.id })
    if (!next) return
    selectedTaskId = null
    screen = "board"
    taskError = ""
    fire()
  }

  // ---------------------------------------------------------------------------
  // UI helpers
  // ---------------------------------------------------------------------------

  function chip(
    key: string,
    label: string,
    color: SemanticToken = "text-weak",
    fill: SemanticToken = "surface-1",
  ): UiNode {
    return ui.row(
      { key, fill, border: "border-weak", borderWidth: 1, radius: 999, px: 8, py: 2, align: "center" },
      [ui.text(label, { key: key + "-t", size: 11, color, weight: "medium" })],
    )
  }

  function errorBanner(
    view: View,
    key: string,
    message: string,
    retry?: () => void,
  ): UiNode {
    return ui.row(
      {
        key,
        w: "full",
        fill: "status-danger-bg",
        border: "border-weak",
        radius: 10,
        pad: 10,
        gap: 8,
        align: "center",
        wrap: true,
      },
      [
        ui.text(message, {
          key: key + "-msg",
          size: 12,
          color: "status-danger",
          wrap: true,
          grow: 1,
          minW: 160,
        }),
        retry
          ? ui.button({
              key: key + "-retry",
              text: t("retry"),
              variant: "outline",
              size: "small",
              onPress: view.Handler(retry),
            })
          : null,
      ],
    )
  }

  function loadingBlock(key: string, label: string): UiNode {
    return ui.col({ key, w: "full", center: true, gap: 10, pad: 28 }, [
      ui.loader({ key: key + "-spinner" }),
      ui.text(label, { key: key + "-text", size: 12, color: "text-weak" }),
    ])
  }

  function emptyBlock(key: string, title: string, hint: string, action?: UiNode): UiNode {
    return ui.col({ key, w: "full", center: true, gap: 8, pad: 24 }, [
      ui.text(title, { key: key + "-title", size: 14, weight: "semibold", color: "text-strong" }),
      ui.text(hint, { key: key + "-hint", size: 12, color: "text-weak", textAlign: "center", wrap: true }),
      action ?? null,
    ])
  }

  function fieldLabel(key: string, label: string): UiNode {
    return ui.text(label, { key, size: 11, color: "text-weak", weight: "medium" })
  }

  function iconButton(
    view: View,
    key: string,
    options: {
      icon: string
      label: string
      help?: string
      color?: SemanticToken
      selected?: boolean
      disabled?: boolean
      size?: number
      iconSize?: number
      onPress: () => void | Promise<void>
    },
  ): UiNode {
    const size = options.size ?? 32
    const selected = options.selected === true
    const props: Record<string, any> = {
      key,
      w: size,
      h: size,
      center: true,
      radius: 8,
      focusable: true,
      role: "button",
      label: options.label,
      help: options.help ?? options.label,
      helpSide: "top",
      hover: "surface-hover",
      press: "surface-press",
      border: selected ? "border-strong" : "border-weak",
      borderWidth: 1,
      ...(selected ? { fill: "surface-selected" } : {}),
      ...(options.disabled ? { disabled: true } : {}),
      onPress: view.Handler(async () => {
        if (!options.disabled) await options.onPress()
      }),
    }
    return ui.row(props, [
      ui.icon(options.icon, {
        key: key + "-icon",
        size: options.iconSize ?? 17,
        color: options.color ?? "icon-base",
      }),
    ])
  }

  function textOptionButtons(
    view: View,
    keyPrefix: string,
    options: { value: string; label: string; help?: string }[],
    current: string,
    disabled: boolean,
    onSelect: (value: string) => void | Promise<void>,
  ): UiNode {
    return ui.row(
      { key: keyPrefix, gap: 6, align: "center", wrap: true },
      options.map((option) =>
        ui.button({
          key: keyPrefix + "-" + option.value,
          text: option.label,
          ...(option.help ? { help: option.help, helpSide: "top" as Side } : {}),
          variant: option.value === current ? "primary" : "outline",
          size: "small",
          pressed: option.value === current,
          disabled,
          onPress: view.Handler(async () => {
            if (option.value !== current) await onSelect(option.value)
          }),
        }),
      ),
    )
  }

  function priorityOptionButtons(
    view: View,
    keyPrefix: string,
    options: { value: string; label: string; help?: string }[],
    current: string,
    disabled: boolean,
    onSelect: (value: string) => void | Promise<void>,
  ): UiNode {
    return ui.row(
      { key: keyPrefix, gap: 6, align: "center", wrap: true },
      options.map((option) => {
        const selected = option.value === current
        const tone: SemanticToken | null =
          option.value === "urgent" ? "status-warning" : option.value === "high" ? "status-danger" : null
        const fill =
          option.value === "urgent"
            ? "status-warning-bg"
            : option.value === "high"
              ? "status-danger-bg"
              : "surface-selected"
        return ui.row(
          {
            key: keyPrefix + "-" + option.value,
            role: "button",
            focusable: true,
            label: option.label,
            ...(option.help ? { help: option.help, helpSide: "top" } : {}),
            px: 10,
            py: 5,
            radius: 8,
            border: selected ? (tone ?? "border-strong") : (tone ?? "border-weak"),
            borderWidth: 1,
            ...(selected ? { fill } : {}),
            hover: "surface-hover",
            press: "surface-press",
            ...(disabled ? { disabled: true } : {}),
            onPress: view.Handler(async () => {
              if (!disabled && option.value !== current) await onSelect(option.value)
            }),
          },
          [
            ui.text(option.label, {
              key: keyPrefix + "-" + option.value + "-t",
              size: 12,
              color: tone ?? (selected ? "text-strong" : "text-base"),
              weight: selected ? "semibold" : "medium",
            }),
          ],
        )
      }),
    )
  }

  function renderCalendar(
    view: View,
    keyPrefix: string,
    monthKey: string,
    selected: string,
    disabled: boolean,
    onPick: (value: string) => void | Promise<void>,
    onChangeMonth: (monthKey: string) => void,
  ): UiNode {
    const [yearText, monthText] = monthKey.split("-")
    const year = Number(yearText) || new Date().getFullYear()
    const month = Number(monthText) || 1
    const firstDay = new Date(year, month - 1, 1)
    const daysInMonth = new Date(year, month, 0).getDate()
    const offset = (firstDay.getDay() + 6) % 7
    const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    const totalCells = offset + daysInMonth
    const rowCount = Math.ceil(totalCells / 7)
    const today = todayStr()
    const rows: UiNode[] = []
    for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
      const cells: UiNode[] = []
      for (let col = 0; col < 7; col += 1) {
        const day = rowIndex * 7 + col - offset + 1
        if (day < 1 || day > daysInMonth) {
          cells.push(ui.row({ key: keyPrefix + "-empty-" + String(rowIndex) + "-" + String(col), w: 34, h: 30 }))
          continue
        }
        const value = dateFromParts(year, month, day)
        const isSelected = value === selected
        const isToday = value === today
        const dayProps: Record<string, any> = {
          key: keyPrefix + "-day-" + value,
          w: 34,
          h: 30,
          center: true,
          radius: 8,
          focusable: true,
          role: "button",
          label: isToday ? String(day) + " · " + t("dueToday") : String(day),
          hover: "surface-hover",
          press: "surface-press",
          border: isSelected || isToday ? "border-strong" : "border-weak",
          borderWidth: isSelected || isToday ? 2 : 1,
          ...(isSelected ? { fill: "accent" } : isToday ? { fill: "surface-selected" } : {}),
          ...(isToday ? { help: t("dueToday"), helpSide: "top" } : {}),
          ...(disabled ? { disabled: true } : {}),
          onPress: view.Handler(async () => {
            if (!disabled) await onPick(value)
          }),
        }
        cells.push(
          ui.row(dayProps, [
            ui.text(String(day), {
              key: keyPrefix + "-daytext-" + value,
              size: 11,
              weight: isSelected || isToday ? "bold" : "regular",
              color: isSelected ? "text-on-accent" : isToday ? "text-strong" : "text-base",
              tabular: true,
            }),
          ]),
        )
      }
      rows.push(ui.row({ key: keyPrefix + "-week-" + String(rowIndex), gap: 4, w: "full" }, cells))
    }
    return ui.col(
      {
        key: keyPrefix + "-root",
        gap: 6,
        w: "full",
        fill: "surface-1",
        border: "border-weak",
        borderWidth: 1,
        radius: 10,
        pad: 10,
      },
      [
        ui.row({ key: keyPrefix + "-head", gap: 6, align: "center", w: "full" }, [
          iconButton(view, keyPrefix + "-prev", {
            icon: ICON.arrowLeft,
            label: t("prevMonth"),
            color: "text-weak",
            size: 28,
            iconSize: 15,
            disabled,
            onPress: () => onChangeMonth(shiftMonth(monthKey, -1)),
          }),
          ui.text(monthLabel(monthKey), {
            key: keyPrefix + "-label",
            size: 12,
            weight: "semibold",
            color: "text-strong",
            grow: 1,
            textAlign: "center",
          }),
          iconButton(view, keyPrefix + "-next", {
            icon: ICON.arrowRight,
            label: t("nextMonth"),
            color: "text-weak",
            size: 28,
            iconSize: 15,
            disabled,
            onPress: () => onChangeMonth(shiftMonth(monthKey, 1)),
          }),
        ]),
        ui.row(
          { key: keyPrefix + "-weekdays", gap: 4, w: "full" },
          weekdays.map((name, index) =>
            ui.text(name, {
              key: keyPrefix + "-wd-" + String(index),
              size: 10,
              color: "text-weaker",
              w: 34,
              textAlign: "center",
            }),
          ),
        ),
        ...rows,
      ],
    )
  }

  function renderTaskControls(
    view: View,
    keyPrefix: string,
    values: { status: Status; priority: Priority; dueDate: string },
    disabled: boolean,
    calendarOpen: boolean,
    calendarMonth: string,
    handlers: {
      onStatus: (value: Status) => void | Promise<void>
      onPriority: (value: Priority) => void | Promise<void>
      onDue: (value: string) => void | Promise<void>
      onToggleCalendar: () => void
      onCalendarMonth: (monthKey: string) => void
    },
    statusOptions: { value: string; label: string; help?: string }[] = mainStatusOptions(),
  ): UiNode {
    return ui.col({ key: keyPrefix + "-wrap", gap: 12, w: "full" }, [
      ui.row({ key: keyPrefix + "-row", gap: 18, align: "start", wrap: true, w: "full" }, [
        ui.col({ key: keyPrefix + "-status-group", gap: 6, align: "start" }, [
          fieldLabel(keyPrefix + "-status-label", t("fieldStatus")),
          textOptionButtons(view, keyPrefix + "-status", statusOptions, values.status, disabled, (value) =>
            handlers.onStatus(value as Status),
          ),
        ]),
        ui.col({ key: keyPrefix + "-priority-group", gap: 6, align: "start" }, [
          fieldLabel(keyPrefix + "-priority-label", t("fieldPriority")),
          priorityOptionButtons(view, keyPrefix + "-priority", priorityOptions(), values.priority, disabled, (value) =>
            handlers.onPriority(value as Priority),
          ),
        ]),
        ui.col({ key: keyPrefix + "-due-group", gap: 6, align: "start" }, [
          fieldLabel(keyPrefix + "-due-label", t("fieldDue")),
          ui.row(
            {
              key: keyPrefix + "-due-btn",
              role: "button",
              focusable: true,
              label: (values.dueDate ? formatDate(values.dueDate) : t("dueNotSet")) + " · " + t("calendar"),
              help: t("help.calendar"),
              helpSide: "top",
              gap: 6,
              align: "center",
              px: 10,
              py: 6,
              radius: 8,
              fill: "surface-1",
              border: calendarOpen ? "border-strong" : "border-weak",
              borderWidth: 1,
              hover: "surface-hover",
              press: "surface-press",
              ...(disabled ? { disabled: true } : {}),
              onPress: view.Handler(async () => {
                if (!disabled) await handlers.onToggleCalendar()
              }),
            },
            [
              ui.icon(ICON.calendar, {
                key: keyPrefix + "-due-icon",
                size: 15,
                color: "text-weak",
              }),
              ui.text(values.dueDate ? formatDate(values.dueDate) : t("dueNotSet"), {
                key: keyPrefix + "-due-text",
                size: 12,
                color: "text-strong",
                weight: "medium",
                tabular: true,
              }),
            ],
          ),
        ]),
      ]),
      calendarOpen
        ? renderCalendar(
            view,
            keyPrefix + "-cal",
            calendarMonth,
            values.dueDate,
            disabled,
            handlers.onDue,
            handlers.onCalendarMonth,
          )
        : null,
    ])
  }

  function renderProjectCard(view: View, project: ProjectItem): UiNode {
    const key = "project-card-" + project.id
    const initial = (project.name.trim().charAt(0) || "?").toUpperCase()
    const counts = project.counts
    const chips: UiNode[] = []
    if (counts) {
      if (counts.in_progress > 0) {
        chips.push(
          chip(key + "-c-progress", statusLabel("in_progress") + " · " + String(counts.in_progress), "status-info", "status-info-bg"),
        )
      }
      if (counts.review > 0) {
        chips.push(chip(key + "-c-review", statusLabel("review") + " · " + String(counts.review)))
      }
      if (counts.rework > 0) {
        chips.push(chip(key + "-c-rework", statusLabel("rework") + " · " + String(counts.rework)))
      }
      if (counts.backlog > 0) {
        chips.push(chip(key + "-c-backlog", statusLabel("backlog") + " · " + String(counts.backlog)))
      }
      if (counts.done > 0) {
        chips.push(chip(key + "-c-done", statusLabel("done") + " · " + String(counts.done)))
      }
    }
    return ui.col(
      {
        key,
        w: "full",
        gap: 8,
        fill: "surface-2",
        border: "border-weak",
        borderWidth: 1,
        radius: 12,
        pad: 12,
        cursor: "pointer",
        hover: "surface-hover",
        press: "surface-press",
        focusable: true,
        role: "button",
        label: project.name,
        onPress: view.Handler(() => openProject(project)),
      },
      [
        ui.row({ key: key + "-row", w: "full", gap: 10, align: "center" }, [
          ui.row(
            { key: key + "-avatar", w: 34, h: 34, center: true, radius: 10, fill: "surface-3", shrink: true },
            [ui.text(initial, { key: key + "-avatar-t", size: 14, weight: "semibold", color: "text-strong" })],
          ),
          ui.col({ key: key + "-info", gap: 2, grow: 1, minW: 0 }, [
            ui.text(project.name, {
              key: key + "-name",
              size: 14,
              weight: "semibold",
              color: "text-strong",
              truncate: true,
            }),
            project.directory
              ? ui.text(project.directory, {
                  key: key + "-dir",
                  size: 11,
                  color: "text-weak",
                  truncate: true,
                })
              : null,
          ]),
        ]),
        chips.length > 0
          ? ui.row({ key: key + "-chips", w: "full", gap: 6, align: "center", wrap: true }, chips)
          : ui.text(t("noTasks"), { key: key + "-empty", size: 11, color: "text-weaker" }),
      ],
    )
  }

  function renderProjects(view: View): UiNode {
    if (projectsLoading && projects.length === 0) {
      return loadingBlock("projects-loading", t("loadingProjects"))
    }
    if (projectsError && projects.length === 0) {
      return errorBanner(view, "projects-error", projectsError, () => loadProjects(false))
    }
    if (projects.length === 0) {
      return emptyBlock("projects-empty", t("noProjects"), t("noProjectsHint"))
    }
    return ui.col({ key: "projects-root", w: "full", gap: 10 }, [
      projectsError ? errorBanner(view, "projects-stale-error", projectsError, () => loadProjects(false)) : null,
      ui.text(t("chooseProject"), { key: "projects-hint", size: 12, color: "text-weak", wrap: true }),
      ...projects.map((project) => renderProjectCard(view, project)),
    ])
  }

  function renderTopBar(view: View): UiNode {
    if (screen === "projects") {
      return ui.row(
        {
          key: "topbar-projects",
          w: "full",
          px: 16,
          py: 10,
          gap: 8,
          align: "center",
          justify: "between",
          wrap: true,
        },
        [
          ui.row({ key: "topbar-projects-left", gap: 8, align: "center" }, [
            ui.text(t("projectsTitle"), { key: "topbar-projects-title", size: 13, weight: "semibold", color: "text-strong" }),
            projects.length > 0
              ? ui.text(t("projectsCount", { count: projects.length }), {
                  key: "topbar-projects-count",
                  size: 12,
                  color: "text-weak",
                })
              : null,
          ]),
          ui.button({
            key: "topbar-projects-refresh",
            text: t("refresh"),
            variant: "outline",
            size: "small",
            disabled: projectsLoading,
            onPress: view.Handler(() => loadProjects(false)),
          }),
        ],
      )
    }
    const project = selectedProject
    return ui.frame(
      {
        key: "topbar-scene",
        direction: "row",
        w: "full",
        px: 16,
        py: 10,
        gap: 10,
        align: "center",
        wrap: true,
      },
      [
        ui.button({
          key: "topbar-back",
          text: screen === "board" ? t("backToProjects") : t("backToBoard"),
          variant: "outline",
          size: "small",
          onPress: view.Handler(() => {
            if (screen === "board") backToProjects()
            else if (screen === "task" || screen === "create") backToBoard()
          }),
        }),
        ui.col({ key: "topbar-project", gap: 2, grow: 1, minW: 140 }, [
          ui.text(project ? project.name : t("dialogTitle"), {
            key: "topbar-project-name",
            size: 14,
            weight: "semibold",
            color: "text-strong",
            truncate: true,
          }),
          project && project.directory
            ? ui.text(project.directory, {
                key: "topbar-project-dir",
                size: 11,
                color: "text-weak",
                truncate: true,
              })
            : null,
        ]),
        screen === "board"
          ? ui.button({
              key: "topbar-new-task",
              text: t("newTask"),
              variant: "primary",
              size: "small",
              disabled: busy || !project,
              onPress: view.Handler(() => openCreate()),
            })
          : null,
      ],
    )
  }

  function renderTaskCard(view: View, task: Task): UiNode {
    const key = "task-card-" + task.id
    const heading = taskHeadingText(task)
    const preview = task.title.trim() && task.description.trim() ? descriptionPreview(task.description) : ""
    const total = task.subtasks.length
    const done = task.subtasks.filter((subtask) => subtask.status === "done").length
    const prioStyle = priorityChipColors(task.priority)
    const dueStyle = dueChipStyle(task.dueDate, task.status)
    const chips: UiNode[] = [
      chip(key + "-prio", priorityLabel(task.priority), prioStyle.color, prioStyle.fill),
    ]
    if (dueStyle) {
      chips.push(chip(key + "-due", dueStyle.label, dueStyle.color, dueStyle.fill))
    }
    if (total > 0) {
      chips.push(
        chip(key + "-sub", t("subtasksProgress", { done, total })),
      )
    }
    return ui.col(
      {
        key,
        w: "full",
        gap: 6,
        fill: "surface-2",
        border: task.status === "in_progress" ? "status-info" : "border-weak",
        borderWidth: task.status === "in_progress" ? 2 : 1,
        radius: 10,
        pad: 10,
        cursor: "pointer",
        hover: "surface-hover",
        press: "surface-press",
        focusable: true,
        role: "button",
        label: task.id + " " + heading,
        onPress: view.Handler(() => openTask(task.id)),
      },
      [
        ui.row({ key: key + "-head", w: "full", gap: 5, align: "start" }, [
          ui.text(task.id, { key: key + "-id", size: 11, color: "text-weaker", mono: true }),
          ui.text(heading, {
            key: key + "-title",
            size: 13,
            weight: "medium",
            color: "text-strong",
            wrap: true,
            grow: 1,
            minW: 0,
          }),
        ]),
        preview
          ? ui.text(preview, {
              key: key + "-desc",
              size: 11,
              color: "text-weak",
              wrap: true,
              maxLines: 2,
              truncate: true,
            })
          : null,
        ui.row({ key: key + "-chips", w: "full", gap: 6, align: "center", wrap: true }, chips),
      ],
    )
  }

  function renderBoard(view: View): UiNode {
    if (!selectedProject) return renderProjects(view)
    if (boardError && !board) {
      return errorBanner(view, "board-error", boardError, () => loadBoard(selectedProject!, false))
    }
    if (boardLoading && !board) return loadingBlock("board-loading", t("loadingBoard"))
    const currentBoard = board
    if (!currentBoard) return loadingBlock("board-loading", t("loadingBoard"))
    const query = searchText
    const matches = (task: Task): boolean => {
      if (!query) return true
      if (task.id.toLowerCase().includes(query)) return true
      if (task.title.toLowerCase().includes(query)) return true
      if (task.description.toLowerCase().includes(query)) return true
      return task.subtasks.some((subtask) => subtask.title.toLowerCase().includes(query))
    }
    const filtered = currentBoard.tasks.filter(matches)
    const children: (UiNode | null)[] = []
    children.push(
      ui.row({ key: "board-search-row", w: "full", gap: 8, align: "center", wrap: true }, [
        ui.field({
          key: "board-search-field",
          editor: searchEditor,
          placeholder: t("searchPlaceholder"),
          size: "normal",
          grow: 1,
          minW: 200,
          clearable: true,
        }),
      ]),
    )
    if (taskError) children.push(errorBanner(view, "board-task-error", taskError))
    if (boardError) children.push(errorBanner(view, "board-stale-error", boardError, () => loadBoard(selectedProject!, true)))
    if (currentBoard.tasks.length === 0) {
      children.push(
        emptyBlock(
          "board-empty",
          t("noTasks"),
          t("noTasksHint"),
          ui.button({
            key: "board-empty-create",
            text: t("newTask"),
            variant: "primary",
            size: "small",
            disabled: busy,
            onPress: view.Handler(() => openCreate()),
          }),
        ),
      )
    } else if (query && filtered.length === 0) {
      children.push(emptyBlock("board-no-results", t("noSearchResults"), ""))
    } else {
      for (const status of STATUS_GROUPS) {
        const groupTasks = filtered.filter((task) => task.status === status).sort(compareTasks)
        if (groupTasks.length === 0) continue
        const key = "group-" + status
        const isDone = status === "done"
        const header = ui.row(
          {
            key: key + "-head",
            w: "full",
            gap: 8,
            align: "center",
            pad: 6,
            radius: 8,
            ...(isDone
              ? {
                  cursor: "pointer",
                  hover: "surface-hover",
                  press: "surface-press",
                  focusable: true,
                  role: "button",
                  label: statusLabel(status),
                  onPress: view.Handler(() => {
                    doneOpen = !doneOpen
                    fire()
                  }),
                }
              : {}),
          },
          [
            ui.row({ key: key + "-dot", w: 8, h: 8, radius: 999, fill: statusDotColor(status) }),
            ui.text(statusLabel(status), {
              key: key + "-label",
              size: 12,
              weight: "semibold",
              color: "text-strong",
              grow: 1,
            }),
            ui.text(String(groupTasks.length), {
              key: key + "-count",
              size: 11,
              color: "text-weak",
              tabular: true,
            }),
            isDone
              ? ui.text(doneOpen ? "▾" : "▸", { key: key + "-chevron", size: 12, color: "text-weak" })
              : null,
          ],
        )
        children.push(ui.col({ key, w: "full", gap: 6 }, [header]))
        if (!isDone || doneOpen) {
          const cards = groupTasks.map((task) => renderTaskCard(view, task))
          children.push(ui.col({ key: key + "-cards", w: "full", gap: 6, pl: 4 }, cards))
        }
      }
    }
    return ui.col({ key: "board-root", w: "full", gap: 10 }, children)
  }

  function renderCreate(view: View): UiNode {
    return ui.col({ key: "create-root", w: "full", gap: 12 }, [
      taskError ? errorBanner(view, "create-error", taskError) : null,
      ui.col(
        {
          key: "create-form",
          w: "full",
          gap: 14,
          fill: "surface-2",
          border: "border-weak",
          borderWidth: 1,
          radius: 12,
          pad: 14,
        },
        [
          ui.col({ key: "create-title-col", gap: 4, w: "full" }, [
            fieldLabel("create-title-label", t("fieldTitleOptional")),
            ui.field({
              key: "create-title-field",
              editor: newTitleEditor,
              placeholder: t("titlePlaceholder"),
              size: "normal",
              w: "full",
            }),
          ]),
          ui.col({ key: "create-desc-col", gap: 4, w: "full" }, [
            fieldLabel("create-desc-label", t("fieldDescriptionRequired")),
            ui.field({
              key: "create-desc-field",
              editor: newDescEditor,
              placeholder: t("descPlaceholder"),
              multiline: true,
              minH: 110,
              w: "full",
            }),
          ]),
          renderTaskControls(
            view,
            "create-meta",
            { status: createStatus, priority: createPriority, dueDate: createDueDate },
            busy,
            createCalendarOpen,
            createCalMonth,
            {
              onStatus: (value) => {
                createStatus = value
                fire()
              },
              onPriority: (value) => {
                createPriority = value
                fire()
              },
              onDue: (value) => {
                createDueDate = value
                createCalendarOpen = false
                if (value) createCalMonth = monthKeyFromDate(value)
                fire()
              },
              onToggleCalendar: () => {
                createCalendarOpen = !createCalendarOpen
                if (createCalendarOpen) createCalMonth = monthKeyFromDate(createDueDate || todayStr())
                fire()
              },
              onCalendarMonth: (monthKey) => {
                createCalMonth = monthKey
                fire()
              },
            },
            createStatusOptions(),
          ),
          ui.row({ key: "create-actions", w: "full", gap: 8, align: "center", wrap: true }, [
            ui.button({
              key: "create-submit",
              text: t("create"),
              icon: ICON.plus,
              help: t("help.createTask"),
              helpSide: "top",
              variant: "primary",
              size: "normal",
              disabled: busy,
              loading: busy,
              onPress: view.Handler(async () => {
                await createTaskFromDraft()
              }),
            }),
            ui.button({
              key: "create-cancel",
              text: t("cancel"),
              variant: "outline",
              size: "normal",
              disabled: busy,
              onPress: view.Handler(() => backToBoard()),
            }),
          ]),
        ],
      ),
    ])
  }

  function activityText(entry: ActivityEntry): string {
    switch (entry.kind) {
      case "created":
        return t("activity.created")
      case "updated":
        return t("activity.updated", { note: noteLabel(entry.note) })
      case "status": {
        const note = entry.note ? " (" + noteLabel(entry.note) + ")" : ""
        return t("activity.status", {
          from: statusLabel(entry.from),
          to: statusLabel(entry.to),
          note,
        })
      }
      case "priority":
        return t("activity.priority", {
          from: priorityLabel(entry.from),
          to: priorityLabel(entry.to),
        })
      case "due":
        return t("activity.due", {
          from: entry.from ? formatDate(entry.from) : t("noDueShort"),
          to: entry.to ? formatDate(entry.to) : t("noDueShort"),
        })
      case "subtask_added":
        return t("activity.subtaskAdded", { subtask: entry.note ?? "" })
      case "subtask_status":
        return t("activity.subtaskStatus", {
          subtask: entry.note ?? "",
          from: subtaskStatusLabel(entry.from),
          to: subtaskStatusLabel(entry.to),
        })
      case "subtask_removed":
        return t("activity.subtaskRemoved", { subtask: entry.note ?? "" })
      case "review_requested": {
        const match = (entry.note ?? "").match(/\d+/)
        return t("activity.reviewRequested", { count: match ? match[0] : entry.note ?? "" })
      }
      default:
        return entry.note ?? String(entry.kind)
    }
  }

  function renderSubtaskRow(view: View, task: Task, subtask: Subtask): UiNode {
    const key = "subtask-" + subtask.id
    return ui.row(
      {
        key,
        w: "full",
        gap: 10,
        align: "start",
        fill: "surface-1",
        border: "border-weak",
        borderWidth: 1,
        radius: 8,
        pad: 8,
      },
      [
        ui.col({ key: key + "-info", gap: 4, grow: 1, minW: 0 }, [
          ui.row({ key: key + "-top", gap: 6, align: "center", wrap: true }, [
            ui.text(subtask.id, {
              key: key + "-id",
              size: 11,
              color: "text-weaker",
              mono: true,
            }),
            ui.text(kindLabel(subtask.kind), {
              key: key + "-kind",
              size: 11,
              color: "text-base",
              weight: "medium",
            }),
          ]),
          ui.text(subtask.title, {
            key: key + "-title",
            size: 12,
            color: subtask.status === "done" ? "text-weak" : "text-base",
            wrap: true,
            selectable: true,
          }),
        ]),
        ui.row({ key: key + "-buttons", gap: 6, align: "center", shrink: true }, [
          (() => {
            const style = subtaskStatusStyle(subtask.status)
            const next = nextSubtaskStatus(subtask.status)
            return ui.row(
              {
                key: key + "-status-toggle",
                role: "button",
                focusable: true,
                label: subtaskStatusLabel(subtask.status),
                help: t(("help.subtaskCycle." + subtask.status) as MessageKey),
                helpSide: "top",
                gap: 4,
                align: "center",
                px: 10,
                py: 5,
                radius: 8,
                border: style.color,
                borderWidth: 1,
                fill: style.fill,
                hover: "surface-hover",
                press: "surface-press",
                ...(busy ? { disabled: true } : {}),
                onPress: view.Handler(async () => {
                  if (!busy) await changeSubtaskStatus(subtask.id, next)
                }),
              },
              [
                ui.text(subtaskStatusLabel(subtask.status), {
                  key: key + "-status-toggle-t",
                  size: 12,
                  color: style.color,
                  weight: "semibold",
                }),
              ],
            )
          })(),
          iconButton(view, key + "-delete", {
            icon: ICON.trash,
            label: t("help.deleteSubtask"),
            help: t("help.deleteSubtask"),
            color: "status-danger",
            disabled: busy,
            size: 28,
            iconSize: 15,
            onPress: async () => {
              await deleteSubtaskAction(subtask.id)
            },
          }),
        ]),
      ],
    )
  }

  function sectionToggleHeader(
    view: View,
    key: string,
    title: string,
    countText: string | null,
    open: boolean,
    onToggle: () => void,
  ): UiNode {
    return ui.row(
      {
        key,
        w: "full",
        gap: 8,
        align: "center",
        pad: open ? 0 : 4,
        radius: 8,
        cursor: "pointer",
        hover: "surface-hover",
        press: "surface-press",
        focusable: true,
        role: "button",
        label: title + (countText ? " " + countText : ""),
        onPress: view.Handler(() => onToggle()),
      },
      [
        ui.row({ key: key + "-label", gap: 4, align: "center", grow: 1, minW: 0 }, [
          ui.text(title, {
            key: key + "-title",
            size: 13,
            weight: "semibold",
            color: "text-strong",
          }),
          ui.text(open ? "▾" : "▸", {
            key: key + "-arrow",
            size: 17,
            color: "text-weak",
          }),
        ]),
        countText
          ? ui.text(countText, {
              key: key + "-count",
              size: 11,
              color: "text-weak",
              tabular: true,
            })
          : null,
      ],
    )
  }

  function renderDescriptionLines(key: string, text: string): UiNode {
    const lines = text.split(/\r?\n/)
    return ui.col(
      { key, gap: 4, w: "full" },
      lines.map((line, index) =>
        line.trim() === ""
          ? ui.row({ key: key + "-gap-" + String(index), w: "full", h: 6 })
          : ui.text(line, {
              key: key + "-line-" + String(index),
              size: 13,
              color: "text-base",
              wrap: true,
              selectable: true,
            }),
      ),
    )
  }

  function renderTask(view: View): UiNode {
    const task = selectedTask()
    if (!task) {
      return ui.col({ key: "task-missing", w: "full", gap: 10 }, [
        ui.text(t("noTasks"), { key: "task-missing-text", size: 13, color: "text-weak" }),
        ui.button({
          key: "task-missing-back",
          text: t("backToBoard"),
          variant: "outline",
          size: "small",
          onPress: view.Handler(() => backToBoard()),
        }),
      ])
    }
    const key = "task-detail-" + task.id
    const total = task.subtasks.length
    const done = task.subtasks.filter((subtask) => subtask.status === "done").length
    const children: (UiNode | null)[] = []
    children.push(taskError ? errorBanner(view, key + "-error", taskError) : null)

    const prioStyle = priorityChipColors(task.priority)
    const dueStyle = dueChipStyle(task.dueDate, task.status)
    const headerChips = ui.row({ key: key + "-chips", gap: 8, align: "center", wrap: true }, [
      ui.text(task.id, { key: key + "-id", size: 12, color: "text-weaker", mono: true }),
      chip(key + "-prio-head", priorityLabel(task.priority), prioStyle.color, prioStyle.fill),
      dueStyle ? chip(key + "-due-head", dueStyle.label, dueStyle.color, dueStyle.fill) : null,
      total > 0 ? chip(key + "-sub-head", t("subtasksProgress", { done, total }), "text-weak") : null,
    ])
    const headerActions = !editingTask
      ? ui.row({ key: key + "-head-actions", gap: 6, align: "center" }, [
          iconButton(view, key + "-edit", {
            icon: ICON.edit,
            label: t("editTask"),
            help: t("help.editTask"),
            color: "text-base",
            disabled: busy,
            onPress: () => startEditTask(),
          }),
          iconButton(view, key + "-delete", {
            icon: ICON.trash,
            label: t("help.deleteTask"),
            help: t("help.deleteTask"),
            color: "status-danger",
            disabled: busy,
            onPress: async () => {
              await deleteCurrentTask()
            },
          }),
        ])
      : null
    children.push(
      ui.row(
        { key: key + "-head", w: "full", gap: 8, align: "center", justify: "between", wrap: true },
        [headerChips, headerActions],
      ),
    )

    if (!editingTask) {
      const main: (UiNode | null)[] = []
      if (task.title.trim()) {
        main.push(
          ui.text(task.title, {
            key: key + "-ro-title",
            size: 18,
            weight: "semibold",
            color: "text-strong",
            wrap: true,
            selectable: true,
          }),
        )
      }
      main.push(renderDescriptionLines(key + "-ro-desc", task.description))
      children.push(
        ui.col(
          {
            key: key + "-main",
            w: "full",
            gap: 10,
            fill: "surface-2",
            border: "border-weak",
            borderWidth: 1,
            radius: 12,
            pad: 14,
          },
          main,
        ),
      )
    } else {
      children.push(
        ui.col(
          {
            key: key + "-main",
            w: "full",
            gap: 14,
            fill: "surface-2",
            border: "border-weak",
            borderWidth: 1,
            radius: 12,
            pad: 14,
          },
          [
            ui.col({ key: key + "-title-col", gap: 4, w: "full" }, [
              fieldLabel(key + "-title-label", t("fieldTitleOptional")),
              ui.field({
                key: key + "-title-field",
                editor: taskTitleEditor,
                placeholder: t("titlePlaceholder"),
                size: "normal",
                w: "full",
              }),
            ]),
            ui.col({ key: key + "-desc-col", gap: 4, w: "full" }, [
              fieldLabel(key + "-desc-label", t("fieldDescriptionRequired")),
              ui.field({
                key: key + "-desc-field",
                editor: taskDescEditor,
                placeholder: t("descPlaceholder"),
                multiline: true,
                minH: 110,
                w: "full",
              }),
            ]),
            renderTaskControls(
              view,
              key + "-edit-meta",
              { status: editStatus, priority: editPriority, dueDate: editDueDate },
              busy,
              taskCalendarOpen,
              taskCalMonth,
              {
                onStatus: (value) => {
                  editStatus = value
                  fire()
                },
                onPriority: (value) => {
                  editPriority = value
                  fire()
                },
                onDue: (value) => {
                  editDueDate = value
                  taskCalendarOpen = false
                  if (value) taskCalMonth = monthKeyFromDate(value)
                  fire()
                },
                onToggleCalendar: () => {
                  taskCalendarOpen = !taskCalendarOpen
                  if (taskCalendarOpen) taskCalMonth = monthKeyFromDate(editDueDate || todayStr())
                  fire()
                },
                onCalendarMonth: (monthKey) => {
                  taskCalMonth = monthKey
                  fire()
                },
              },
            ),
            ui.row({ key: key + "-edit-actions", w: "full", gap: 8, align: "center", wrap: true }, [
              ui.button({
                key: key + "-save",
                text: t("saveChanges"),
                variant: "primary",
                size: "small",
                disabled: busy,
                loading: busy,
                onPress: view.Handler(async () => {
                  await saveTaskDetails()
                }),
              }),
              ui.button({
                key: key + "-cancel",
                text: t("cancel"),
                variant: "outline",
                size: "small",
                disabled: busy,
                onPress: view.Handler(() => cancelEditTask()),
              }),
            ]),
          ],
        ),
      )
    }

    if (!editingTask) {
      if (task.status === "review") {
        const reviewChildren: (UiNode | null)[] = [
          ui.row({ key: key + "-review-row", w: "full", gap: 8, align: "center", wrap: true }, [
            ui.text(t("reviewWaiting"), {
              key: key + "-review-text",
              size: 12,
              color: "text-base",
              wrap: true,
              grow: 1,
              minW: 200,
            }),
            ui.button({
              key: key + "-review-approve",
              text: t("approveDone"),
              variant: "primary",
              size: "small",
              disabled: busy,
              onPress: view.Handler(async () => {
                await approveCurrent()
              }),
            }),
            ui.button({
              key: key + "-review-changes",
              text: t("requestChanges"),
              variant: "outline",
              size: "small",
              disabled: busy,
              onPress: view.Handler(() => openFixesComposer()),
            }),
          ]),
        ]
        if (showFixes) {
          reviewChildren.push(
            ui.col({ key: key + "-fixes-form", w: "full", gap: 6 }, [
              ui.text(t("requestChangesHelp"), {
                key: key + "-fixes-help",
                size: 11,
                color: "text-weak",
                wrap: true,
              }),
              ui.field({
                key: key + "-fixes-field",
                editor: fixesEditor,
                placeholder: t("fixesPlaceholder"),
                multiline: true,
                minH: 74,
                w: "full",
              }),
              ui.row({ key: key + "-fixes-actions", w: "full", gap: 8, align: "center", wrap: true }, [
                ui.button({
                  key: key + "-fixes-send",
                  text: t("sendFixes"),
                  variant: "primary",
                  size: "small",
                  disabled: busy,
                  onPress: view.Handler(async () => {
                    await sendFixes()
                  }),
                }),
                ui.button({
                  key: key + "-fixes-cancel",
                  text: t("cancel"),
                  variant: "outline",
                  size: "small",
                  disabled: busy,
                  onPress: view.Handler(() => {
                    showFixes = false
                    fire()
                  }),
                }),
              ]),
            ]),
          )
        }
        children.push(
          ui.col(
            {
              key: key + "-review",
              w: "full",
              gap: 10,
              fill: "surface-2",
              border: "border-weak",
              borderWidth: 1,
              radius: 12,
              pad: 14,
            },
            reviewChildren,
          ),
        )
      } else if (task.status === "rework") {
        children.push(
          ui.row(
            {
              key: key + "-rework-hint",
              w: "full",
              fill: "surface-1",
              border: "border-weak",
              borderWidth: 1,
              radius: 10,
              pad: 10,
            },
            [
              ui.text(t("reworkHint"), {
                key: key + "-rework-hint-text",
                size: 12,
                color: "text-base",
                wrap: true,
              }),
            ],
          ),
        )
      }
    }

    const visibleSubtasks = task.subtasks.filter((subtask) => subtask.kind === newSubtaskKind)
    const visibleDone = visibleSubtasks.filter((subtask) => subtask.status === "done").length
    const subtaskRows = visibleSubtasks.map((subtask) => renderSubtaskRow(view, task, subtask))
    const subtasksHeader = sectionToggleHeader(
      view,
      key + "-subtasks-head",
      t("subtasksTitle"),
      visibleSubtasks.length > 0 ? String(visibleDone) + "/" + String(visibleSubtasks.length) : null,
      subtasksOpen,
      () => {
        subtasksOpen = !subtasksOpen
        fire()
      },
    )
    if (subtasksOpen) {
      children.push(
        ui.col(
          {
            key: key + "-subtasks",
            w: "full",
            gap: 10,
            fill: "surface-2",
            border: "border-weak",
            borderWidth: 1,
            radius: 12,
            pad: 14,
          },
          [
            subtasksHeader,
            ui.row({ key: key + "-subtasks-add", w: "full", gap: 6, align: "center", wrap: true }, [
              ui.field({
                key: key + "-subtasks-field",
                editor: newSubtaskEditor,
                placeholder: t("addSubtaskPlaceholder"),
                size: "normal",
                grow: 1,
                minW: 200,
                onSubmit: view.Handler(async () => {
                  await addSubtaskFromEditor()
                }),
              }),
              ui.button({
                key: key + "-subtasks-add-btn",
                text: t("add"),
                icon: ICON.plus,
                help: t("help.addSubtask"),
                helpSide: "top",
                variant: "outline",
                size: "small",
                disabled: busy,
                onPress: view.Handler(async () => {
                  await addSubtaskFromEditor()
                }),
              }),
            ]),
            ui.row({ key: key + "-subtasks-kind-row", gap: 8, w: "full", align: "center", wrap: true }, [
              fieldLabel(key + "-subtasks-kind-label", t("fieldKind")),
              textOptionButtons(view, key + "-subtasks-kind", kindOptions(), newSubtaskKind, busy, (value) => {
                if (value === "task" || value === "fix") {
                  newSubtaskKind = value
                  fire()
                }
              }),
            ]),
            ...subtaskRows,
            subtaskRows.length === 0
              ? ui.text(t(("emptySubtaskKind." + newSubtaskKind) as MessageKey), {
                  key: key + "-subtasks-empty",
                  size: 12,
                  color: "text-weak",
                })
              : null,
          ],
        ),
      )
    } else {
      children.push(subtasksHeader)
    }

    const recentActivity = task.activity.slice(-10).reverse()
    if (recentActivity.length > 0) {
      const activityHeader = sectionToggleHeader(
        view,
        key + "-activity-head",
        t("activityTitle"),
        null,
        activityOpen,
        () => {
          activityOpen = !activityOpen
          fire()
        },
      )
      if (activityOpen) {
        const activityRows = recentActivity.map((entry, index) =>
          ui.row({ key: key + "-act-" + String(index), w: "full", gap: 8, align: "start" }, [
            ui.text(formatActivityTime(entry.at), {
              key: key + "-act-" + String(index) + "-time",
              size: 11,
              color: "text-weaker",
              mono: true,
              minW: 78,
            }),
            ui.text(t(("actor." + entry.actor) as MessageKey), {
              key: key + "-act-" + String(index) + "-actor",
              size: 11,
              color: "text-weak",
              minW: 52,
            }),
            ui.text(activityText(entry), {
              key: key + "-act-" + String(index) + "-text",
              size: 12,
              color: "text-base",
              wrap: true,
              grow: 1,
            }),
          ]),
        )
        children.push(
          ui.col(
            {
              key: key + "-activity",
              w: "full",
              gap: 8,
              fill: "surface-2",
              border: "border-weak",
              borderWidth: 1,
              radius: 12,
              pad: 14,
            },
            [activityHeader, ...activityRows],
          ),
        )
      } else {
        children.push(activityHeader)
      }
    }

    return ui.col({ key: "task-root", w: "full", gap: 12 }, children)
  }

  function renderScreen(view: View): UiNode {
    if (screen === "projects") return renderProjects(view)
    if (screen === "board") return renderBoard(view)
    if (screen === "create") return renderCreate(view)
    return renderTask(view)
  }

  function headerDescription(): string {
    if (screen === "projects" || !selectedProject) return t("dialogDescription")
    return selectedProject.directory
      ? selectedProject.name + " · " + selectedProject.directory
      : selectedProject.name
  }

  function renderDialog(view: View): UiNode {
    return ui.frame(
      {
        key: "todo-dialog-root",
        direction: "col",
        w: "full",
        h: "full",
        gap: 0,
        focusReturn: "todo-sidebar-btn",
      },
      [
        ui.dialogHeader({
          key: "todo-dialog-header",
          title: t("dialogTitle"),
          description: headerDescription(),
          closeLabel: t("close"),
        }),
        renderTopBar(view),
        ui.divider({ key: "todo-dialog-divider" }),
        ui.col(
          {
            key: "todo-dialog-body",
            grow: 1,
            minH: 0,
            shrink: true,
            scrollY: true,
            px: 16,
            pt: 14,
            pb: 16,
            gap: 14,
            w: "full",
          },
          [renderScreen(view)],
        ),
      ],
    )
  }

  ctx.AddDialog({
    id: DIALOG_ID,
    title: t("dialogTitle"),
    size: "x-large",
    render: (view) => view.Memo("todo-dialog-root", dialogVersion(), () => renderDialog(view)),
  })

  ctx.AddCommand({
    id: "tasks",
    title: t("commandTitle"),
    description: t("commandDescription"),
    keywords: "taskline tasks todo tasker sidebar backlog board kanban project review",
    group: t("commandGroup"),
    slash: { name: "tasks", arguments: true },
    run: () => openTodo(),
  })

  sidebarContribution = ctx.AddSlot({
    id: "todo-sidebar",
    at: "sidebar.section",
    order: 2,
    render: (view) =>
      ui.row(
        {
          key: "todo-sidebar-btn",
          role: "button",
          label: badgeCount > 0 ? t("sidebarLabel") + ": " + String(badgeCount) : t("sidebarLabel"),
          focusable: true,
          w: "full",
          h: 35,
          px: 10,
          gap: 8,
          align: "center",
          radius: 8,
          hover: "surface-hover",
          press: "surface-press",
          hoverGroup: true,
          onPress: view.Handler(() => openTodo()),
        },
        [
          ui.icon("bullet-list", {
            key: "todo-sidebar-icon",
            size: 16,
            color: "#74777b",
            hoverGroupColor: "text-strong",
          }),
          ui.text(t("sidebarLabel"), {
            key: "todo-sidebar-label",
            size: 13,
            color: "#74777b",
            hoverGroupColor: "text-strong",
            grow: 1,
            minW: 0,
          }),
          badgeCount > 0
            ? ui.row(
                {
                  key: "todo-sidebar-badge",
                  px: 7,
                  py: 2,
                  radius: 999,
                  fill: "surface-selected",
                  border: "border-weak",
                  borderWidth: 1,
                  align: "center",
                  justify: "center",
                  shrink: true,
                },
                [
                  ui.text(badgeCount > 99 ? "99+" : String(badgeCount), {
                    key: "todo-sidebar-badge-text",
                    size: 11,
                    weight: "semibold",
                    color: "text-strong",
                    tabular: true,
                  }),
                ],
              )
            : null,
        ],
      ),
  })

  try {
    Sessions.RoutedChanged.Connect(() => {
      scheduleBadgeRefresh()
    })
  } catch {
    // Session routing signal is optional.
  }

  try {
    Server.Connected.Connect((connected) => {
      if (connected) scheduleBadgeRefresh()
    })
  } catch {
    // Server connectivity signal is optional.
  }

  scheduleBadgeRefresh()

  const remoteEvents = Server.OnEvent("rpc.opencode-taskline.", { server: "*" })
  remoteEvents.Connect(() => {
    scheduleBadgeRefresh()
    if (!Dialog.IsOpen(DIALOG_ID)) return
    if (refreshTimer) {
      try {
        refreshTimer.cancel()
      } catch {
        // ignore
      }
      refreshTimer = null
    }
    refreshTimer = task.delay(0.25, () => {
      refreshTimer = null
      if (!Dialog.IsOpen(DIALOG_ID)) return
      if (screen === "projects") loadProjects(true)
      else if ((screen === "board" || screen === "task") && selectedProject) loadBoard(selectedProject, true)
    })
  })
})