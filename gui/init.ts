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
import { normalizeLanguage, translate, type Language, type MessageKey } from "./i18n.ts"

const RPC_ID = "opencode-todo-flow"
const DIALOG_ID = "todo"

let currentLanguage: Language = "en"

function t(key: MessageKey, vars?: Record<string, string | number>): string {
  return translate(currentLanguage, key, vars)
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
  return parts[2] + "." + parts[1] + "." + parts[0]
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

function priorityColor(priority: Priority): SemanticToken {
  if (priority === "urgent") return "status-danger"
  if (priority === "high") return "status-warning"
  if (priority === "medium") return "accent"
  return "text-weak"
}

function statusColor(status: Status): SemanticToken {
  if (status === "in_progress") return "accent"
  if (status === "review") return "status-info"
  if (status === "rework") return "status-warning"
  if (status === "done") return "status-success"
  return "text-weak"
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
  const App = ctx.GetService("App")
  const changed = ctx.CreateSignal()

  const searchEditor = ctx.CreateEditor("")
  const taskTitleEditor = ctx.CreateEditor("")
  const taskDescEditor = ctx.CreateEditor("")
  const taskDueEditor = ctx.CreateEditor("")
  const fixesEditor = ctx.CreateEditor("")
  const newTitleEditor = ctx.CreateEditor("")
  const newDescEditor = ctx.CreateEditor("")
  const newDueEditor = ctx.CreateEditor("")
  const newSubtaskEditor = ctx.CreateEditor("")

  currentLanguage = normalizeLanguage(typeof App.Locale === "function" ? App.Locale() : "en")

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
  let createPriority: Priority = "medium"
  let newSubtaskKind: SubtaskKind = "task"
  let lastTaskUpdatedAt = 0
  let sidebarContribution: Contribution | null = null

  function fire(): void {
    changed.Fire()
  }

  try {
    App.LocaleChanged.Connect(() => {
      const next = normalizeLanguage(typeof App.Locale === "function" ? App.Locale() : "en")
      if (next !== currentLanguage) {
        currentLanguage = next
        fire()
        sidebarContribution?.Refresh()
      }
    })
  } catch {
    // Locale changes are optional.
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
      for (const handle of [searchTimer, refreshTimer]) {
        if (!handle) continue
        try {
          handle.cancel()
        } catch {
          // ignore
        }
      }
      searchTimer = null
      refreshTimer = null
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
      return text + " — сервер плагіна недоступний; перевір, що плагін opencode-todo-flow завантажено."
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
    if (screen !== "task") return
    const task = selectedTask()
    if (!task) return
    if (task.updatedAt === lastTaskUpdatedAt) return
    if (!taskTitleEditor.Focused()) taskTitleEditor.SetText(task.title)
    if (!taskDescEditor.Focused()) taskDescEditor.SetText(task.description)
    if (!taskDueEditor.Focused()) taskDueEditor.SetText(task.dueDate ?? "")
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
    fire()
    if (selectedProject) loadBoard(selectedProject, true)
  }

  function openCreate(): void {
    screen = "create"
    taskError = ""
    createPriority = "medium"
    newTitleEditor.SetText("")
    newDescEditor.SetText("")
    newDueEditor.SetText("")
    fire()
  }

  function openTask(taskId: string): void {
    const task = board?.tasks.find((item) => item.id === taskId)
    if (!task) return
    selectedTaskId = task.id
    screen = "task"
    taskError = ""
    showFixes = false
    taskTitleEditor.SetText(task.title)
    taskDescEditor.SetText(task.description)
    taskDueEditor.SetText(task.dueDate ?? "")
    fixesEditor.SetText("")
    lastTaskUpdatedAt = task.updatedAt
    fire()
  }

  async function createTaskFromDraft(): Promise<void> {
    const title = newTitleEditor.Text().trim()
    if (!title) {
      taskError = t("titleRequired")
      fire()
      return
    }
    const next = await applyMutation("createTask", {
      title,
      description: newDescEditor.Text(),
      priority: createPriority,
      dueDate: newDueEditor.Text().trim(),
    })
    if (!next) return
    screen = "board"
    taskError = ""
    selectedTaskId = null
    newTitleEditor.SetText("")
    newDescEditor.SetText("")
    newDueEditor.SetText("")
    createPriority = "medium"
    fire()
  }

  async function saveTaskDetails(): Promise<void> {
    const task = selectedTask()
    if (!task) return
    const title = taskTitleEditor.Text().trim()
    if (!title) {
      taskError = t("titleRequired")
      fire()
      return
    }
    const next = await applyMutation("updateTask", {
      id: task.id,
      title,
      description: taskDescEditor.Text(),
    })
    if (!next) return
    const updated = selectedTask()
    if (updated) {
      taskTitleEditor.SetText(updated.title)
      taskDescEditor.SetText(updated.description)
    }
    fire()
  }

  async function changeTaskStatus(status: Status): Promise<void> {
    const task = selectedTask()
    if (!task || status === task.status) return
    await applyMutation("updateTask", { id: task.id, status })
  }

  async function changeTaskPriority(priority: Priority): Promise<void> {
    const task = selectedTask()
    if (!task || priority === task.priority) return
    await applyMutation("updateTask", { id: task.id, priority })
  }

  async function applyDue(): Promise<void> {
    const task = selectedTask()
    if (!task) return
    const dueDate = taskDueEditor.Text().trim()
    const next = await applyMutation("updateTask", { id: task.id, dueDate })
    if (!next) return
    const updated = selectedTask()
    if (updated) {
      taskDueEditor.SetText(updated.dueDate ?? "")
      lastTaskUpdatedAt = updated.updatedAt
    }
    fire()
  }

  async function setDueQuick(value: string): Promise<void> {
    taskDueEditor.SetText(value)
    await applyDue()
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

  function statusOptions(): UiSelectOption[] {
    return STATUSES.map((status) => ({ value: status, label: statusLabel(status) }))
  }

  function priorityOptions(): UiSelectOption[] {
    return PRIORITIES.map((priority) => ({ value: priority, label: priorityLabel(priority) }))
  }

  function subtaskStatusOptions(): UiSelectOption[] {
    return (["backlog", "in_progress", "done"] as SubtaskStatus[]).map((status) => ({
      value: status,
      label: subtaskStatusLabel(status),
    }))
  }

  function subtaskKindOptions(): UiSelectOption[] {
    return [
      { value: "task", label: t("kind.task") },
      { value: "fix", label: t("kind.fix") },
    ]
  }

  function renderProjectCard(view: View, project: ProjectItem): UiNode {
    const key = "project-card-" + project.id
    const initial = (project.name.trim().charAt(0) || "?").toUpperCase()
    const counts = project.counts
    const chips: UiNode[] = []
    if (counts) {
      if (counts.in_progress > 0) {
        chips.push(chip(key + "-c-progress", statusLabel("in_progress") + " · " + String(counts.in_progress), "accent"))
      }
      if (counts.review > 0) {
        chips.push(chip(key + "-c-review", statusLabel("review") + " · " + String(counts.review), "status-info"))
      }
      if (counts.rework > 0) {
        chips.push(chip(key + "-c-rework", statusLabel("rework") + " · " + String(counts.rework), "status-warning"))
      }
      if (counts.backlog > 0) {
        chips.push(chip(key + "-c-backlog", statusLabel("backlog") + " · " + String(counts.backlog), "text-weak"))
      }
      if (counts.done > 0) {
        chips.push(chip(key + "-c-done", statusLabel("done") + " · " + String(counts.done), "status-success"))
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
    const total = task.subtasks.length
    const done = task.subtasks.filter((subtask) => subtask.status === "done").length
    const overdue = !!task.dueDate && task.dueDate < todayStr() && task.status !== "done"
    const chips: UiNode[] = [
      chip(key + "-prio", priorityLabel(task.priority), priorityColor(task.priority)),
    ]
    if (task.dueDate) {
      const label = overdue
        ? t("overdue") + " · " + formatDate(task.dueDate)
        : t("dueShort", { date: formatDate(task.dueDate) })
      chips.push(chip(key + "-due", label, overdue ? "status-danger" : "text-weak", overdue ? "status-danger-bg" : "surface-1"))
    }
    if (total > 0) {
      chips.push(
        chip(
          key + "-sub",
          t("subtasksProgress", { done, total }),
          task.status === "rework" && done < total ? "status-warning" : "text-weak",
        ),
      )
    }
    return ui.col(
      {
        key,
        w: "full",
        gap: 6,
        fill: "surface-2",
        border: "border-weak",
        borderWidth: 1,
        radius: 10,
        pad: 10,
        cursor: "pointer",
        hover: "surface-hover",
        press: "surface-press",
        focusable: true,
        role: "button",
        label: task.id + " " + task.title,
        onPress: view.Handler(() => openTask(task.id)),
      },
      [
        ui.row({ key: key + "-head", w: "full", gap: 8, align: "start" }, [
          ui.text(task.id, { key: key + "-id", size: 11, color: "text-weaker", mono: true, minW: 36 }),
          ui.text(task.title, {
            key: key + "-title",
            size: 13,
            weight: "medium",
            color: "text-strong",
            wrap: true,
            grow: 1,
            minW: 0,
          }),
        ]),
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
            ui.row({ key: key + "-dot", w: 8, h: 8, radius: 999, fill: statusColor(status) }),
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
          gap: 12,
          fill: "surface-2",
          border: "border-weak",
          borderWidth: 1,
          radius: 12,
          pad: 14,
        },
        [
          ui.col({ key: "create-title-col", gap: 4, w: "full" }, [
            fieldLabel("create-title-label", t("fieldTitle")),
            ui.field({
              key: "create-title-field",
              editor: newTitleEditor,
              placeholder: t("titlePlaceholder"),
              size: "normal",
              grow: 1,
              w: "full",
              onSubmit: view.Handler(async () => {
                await createTaskFromDraft()
              }),
            }),
          ]),
          ui.col({ key: "create-desc-col", gap: 4, w: "full" }, [
            fieldLabel("create-desc-label", t("fieldDescription")),
            ui.field({
              key: "create-desc-field",
              editor: newDescEditor,
              placeholder: t("descPlaceholder"),
              multiline: true,
              minH: 90,
              w: "full",
            }),
          ]),
          ui.row({ key: "create-meta-row", w: "full", gap: 12, align: "start", wrap: true }, [
            ui.col({ key: "create-prio-col", gap: 4, minW: 150 }, [
              fieldLabel("create-prio-label", t("fieldPriority")),
              ui.select({
                key: "create-prio-select",
                value: createPriority,
                options: priorityOptions(),
                disabled: busy,
                shrink: true,
                onChange: view.Handler((event) => {
                  const value = event.value
                  if (value && (PRIORITIES as readonly string[]).includes(value)) {
                    createPriority = value as Priority
                    fire()
                  }
                }),
              }),
            ]),
            ui.col({ key: "create-due-col", gap: 4, grow: 1, minW: 220 }, [
              fieldLabel("create-due-label", t("fieldDue")),
              ui.field({
                key: "create-due-field",
                editor: newDueEditor,
                placeholder: t("duePlaceholder"),
                size: "normal",
                minW: 130,
                w: 150,
              }),
              ui.row({ key: "create-due-quick", gap: 6, align: "center", wrap: true }, [
                ui.button({
                  key: "create-due-today",
                  text: t("dueToday"),
                  variant: "outline",
                  size: "small",
                  onPress: view.Handler(() => newDueEditor.SetText(todayStr())),
                }),
                ui.button({
                  key: "create-due-tomorrow",
                  text: t("dueTomorrow"),
                  variant: "outline",
                  size: "small",
                  onPress: view.Handler(() => newDueEditor.SetText(addDaysStr(1))),
                }),
                ui.button({
                  key: "create-due-week",
                  text: t("dueWeek"),
                  variant: "outline",
                  size: "small",
                  onPress: view.Handler(() => newDueEditor.SetText(addDaysStr(7))),
                }),
                ui.button({
                  key: "create-due-clear",
                  text: t("dueClear"),
                  variant: "ghost",
                  size: "small",
                  onPress: view.Handler(() => newDueEditor.SetText("")),
                }),
              ]),
            ]),
          ]),
          ui.row({ key: "create-actions", w: "full", gap: 8, align: "center", wrap: true }, [
            ui.button({
              key: "create-submit",
              text: t("create"),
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
        gap: 8,
        align: "center",
        wrap: true,
        fill: "surface-1",
        border: "border-weak",
        borderWidth: 1,
        radius: 8,
        pad: 8,
      },
      [
        ui.text(subtask.id, {
          key: key + "-id",
          size: 11,
          color: "text-weaker",
          mono: true,
          minW: 44,
        }),
        chip(
          key + "-kind",
          kindLabel(subtask.kind),
          subtask.kind === "fix" ? "status-warning" : "text-weak",
          subtask.kind === "fix" ? "status-warning-bg" : "surface-2",
        ),
        ui.text(subtask.title, {
          key: key + "-title",
          size: 12,
          color: subtask.status === "done" ? "text-weak" : "text-base",
          wrap: true,
          grow: 1,
          minW: 120,
        }),
        ui.select({
          key: key + "-status",
          value: subtask.status,
          options: subtaskStatusOptions(),
          disabled: busy,
          shrink: true,
          onChange: view.Handler((event) => {
            const value = event.value
            if (value === "backlog" || value === "in_progress" || value === "done") {
              if (value !== subtask.status) void changeSubtaskStatus(subtask.id, value)
            }
          }),
        }),
        ui.button({
          key: key + "-delete",
          text: t("delete"),
          variant: "ghost",
          size: "small",
          disabled: busy,
          onPress: view.Handler(async () => {
            await deleteSubtaskAction(subtask.id)
          }),
        }),
      ],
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
    const overdue = !!task.dueDate && task.dueDate < todayStr() && task.status !== "done"
    const children: (UiNode | null)[] = []
    children.push(taskError ? errorBanner(view, key + "-error", taskError) : null)
    children.push(
      ui.row({ key: key + "-head", w: "full", gap: 8, align: "center", wrap: true }, [
        ui.text(task.id, { key: key + "-id", size: 12, color: "text-weaker", mono: true }),
        chip(key + "-prio-head", priorityLabel(task.priority), priorityColor(task.priority)),
        task.dueDate
          ? chip(
              key + "-due-head",
              overdue ? t("overdue") + " · " + formatDate(task.dueDate) : t("dueShort", { date: formatDate(task.dueDate) }),
              overdue ? "status-danger" : "text-weak",
              overdue ? "status-danger-bg" : "surface-1",
            )
          : null,
        total > 0
          ? chip(key + "-sub-head", t("subtasksProgress", { done, total }), "text-weak")
          : null,
      ]),
    )

    children.push(
      ui.col(
        {
          key: key + "-main",
          w: "full",
          gap: 12,
          fill: "surface-2",
          border: "border-weak",
          borderWidth: 1,
          radius: 12,
          pad: 14,
        },
        [
          ui.row({ key: key + "-selects", w: "full", gap: 12, align: "start", wrap: true }, [
            ui.col({ key: key + "-status-col", gap: 4, minW: 160, grow: 1 }, [
              fieldLabel(key + "-status-label", t("fieldStatus")),
              ui.select({
                key: key + "-status-select",
                value: task.status,
                options: statusOptions(),
                disabled: busy,
                onChange: view.Handler(async (event) => {
                  const value = event.value
                  if (value && value !== task.status && (STATUSES as readonly string[]).includes(value)) {
                    await changeTaskStatus(value as Status)
                  }
                }),
              }),
            ]),
            ui.col({ key: key + "-prio-col", gap: 4, minW: 160, grow: 1 }, [
              fieldLabel(key + "-prio-label", t("fieldPriority")),
              ui.select({
                key: key + "-prio-select",
                value: task.priority,
                options: priorityOptions(),
                disabled: busy,
                onChange: view.Handler(async (event) => {
                  const value = event.value
                  if (value && value !== task.priority && (PRIORITIES as readonly string[]).includes(value)) {
                    await changeTaskPriority(value as Priority)
                  }
                }),
              }),
            ]),
          ]),
          ui.col({ key: key + "-due-col", gap: 4, w: "full" }, [
            fieldLabel(key + "-due-label", t("fieldDue")),
            ui.row({ key: key + "-due-row", w: "full", gap: 8, align: "center", wrap: true }, [
              ui.field({
                key: key + "-due-field",
                editor: taskDueEditor,
                placeholder: t("duePlaceholder"),
                size: "normal",
                w: 150,
                minW: 130,
                onSubmit: view.Handler(async () => {
                  await applyDue()
                }),
              }),
              ui.button({
                key: key + "-due-apply",
                text: t("applyDue"),
                variant: "outline",
                size: "small",
                disabled: busy,
                onPress: view.Handler(async () => {
                  await applyDue()
                }),
              }),
              ui.button({
                key: key + "-due-today",
                text: t("dueToday"),
                variant: "outline",
                size: "small",
                disabled: busy,
                onPress: view.Handler(async () => {
                  await setDueQuick(todayStr())
                }),
              }),
              ui.button({
                key: key + "-due-tomorrow",
                text: t("dueTomorrow"),
                variant: "outline",
                size: "small",
                disabled: busy,
                onPress: view.Handler(async () => {
                  await setDueQuick(addDaysStr(1))
                }),
              }),
              ui.button({
                key: key + "-due-week",
                text: t("dueWeek"),
                variant: "outline",
                size: "small",
                disabled: busy,
                onPress: view.Handler(async () => {
                  await setDueQuick(addDaysStr(7))
                }),
              }),
              ui.button({
                key: key + "-due-clear",
                text: t("dueClear"),
                variant: "ghost",
                size: "small",
                disabled: busy,
                onPress: view.Handler(async () => {
                  await setDueQuick("")
                }),
              }),
            ]),
          ]),
          ui.col({ key: key + "-title-col", gap: 4, w: "full" }, [
            fieldLabel(key + "-title-label", t("fieldTitle")),
            ui.field({
              key: key + "-title-field",
              editor: taskTitleEditor,
              placeholder: t("titlePlaceholder"),
              size: "normal",
              w: "full",
              onSubmit: view.Handler(async () => {
                await saveTaskDetails()
              }),
            }),
          ]),
          ui.col({ key: key + "-desc-col", gap: 4, w: "full" }, [
            fieldLabel(key + "-desc-label", t("fieldDescription")),
            ui.field({
              key: key + "-desc-field",
              editor: taskDescEditor,
              placeholder: t("descPlaceholder"),
              multiline: true,
              minH: 90,
              w: "full",
            }),
          ]),
          ui.row({ key: key + "-actions", w: "full", gap: 8, align: "center", wrap: true }, [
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
              key: key + "-delete",
              text: t("delete"),
              variant: "ghost",
              size: "small",
              disabled: busy,
              onPress: view.Handler(async () => {
                await deleteCurrentTask()
              }),
            }),
          ]),
        ],
      ),
    )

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
            ui.text(t("requestChangesHelp"), { key: key + "-fixes-help", size: 11, color: "text-weak", wrap: true }),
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
            fill: "status-warning-bg",
            border: "border-weak",
            radius: 10,
            pad: 10,
          },
          [ui.text(t("reworkHint"), { key: key + "-rework-hint-text", size: 12, color: "text-base", wrap: true })],
        ),
      )
    }

    const subtaskRows = task.subtasks.map((subtask) => renderSubtaskRow(view, task, subtask))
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
          ui.row({ key: key + "-subtasks-head", w: "full", gap: 8, align: "center", wrap: true }, [
            ui.text(t("subtasksTitle"), {
              key: key + "-subtasks-title",
              size: 13,
              weight: "semibold",
              color: "text-strong",
              grow: 1,
            }),
            total > 0
              ? ui.text(String(done) + "/" + String(total), {
                  key: key + "-subtasks-count",
                  size: 11,
                  color: "text-weak",
                  tabular: true,
                })
              : null,
          ]),
          ui.row({ key: key + "-subtasks-add", w: "full", gap: 8, align: "center", wrap: true }, [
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
            ui.select({
              key: key + "-subtasks-kind",
              value: newSubtaskKind,
              options: subtaskKindOptions(),
              disabled: busy,
              shrink: true,
              onChange: view.Handler((event) => {
                const value = event.value
                if (value === "task" || value === "fix") {
                  newSubtaskKind = value
                  fire()
                }
              }),
            }),
            ui.button({
              key: key + "-subtasks-add-btn",
              text: t("add"),
              variant: "outline",
              size: "small",
              disabled: busy,
              onPress: view.Handler(async () => {
                await addSubtaskFromEditor()
              }),
            }),
          ]),
          ...subtaskRows,
          subtaskRows.length === 0
            ? ui.text(t("noSubtasks"), { key: key + "-subtasks-empty", size: 12, color: "text-weak" })
            : null,
        ],
      ),
    )

    const recentActivity = task.activity.slice(-10).reverse()
    if (recentActivity.length > 0) {
      const activityRows = recentActivity.map((entry, index) =>
        ui.row(
          { key: key + "-act-" + String(index), w: "full", gap: 8, align: "start" },
          [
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
          ],
        ),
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
          [
            ui.text(t("activityTitle"), {
              key: key + "-activity-title",
              size: 13,
              weight: "semibold",
              color: "text-strong",
            }),
            ...activityRows,
          ],
        ),
      )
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
    render: (view) => view.Memo("todo-dialog-root", String(changed.Version()), () => renderDialog(view)),
  })

  ctx.AddCommand({
    id: "todo",
    title: t("commandTitle"),
    description: t("commandDescription"),
    keywords: "todo туду задачі tasks backlog board дошка",
    group: t("commandGroup"),
    slash: { name: "todo", arguments: true },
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
          label: t("sidebarLabel"),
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
          }),
        ],
      ),
  })

  const remoteEvents = Server.OnEvent("rpc.opencode-todo-flow.", { server: "*" })
  remoteEvents.Connect(() => {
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