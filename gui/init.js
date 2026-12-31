// gui/init.ts
import plugin from "@opencode/plugin";
import ui from "@opencode/ui";

// src/board.ts
var STATUSES = ["backlog", "in_progress", "review", "rework", "done"];
var PRIORITIES = ["urgent", "high", "medium", "low"];
var PRIORITY_RANK = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3
};
function compareTasks(a, b) {
  const priority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (priority !== 0)
    return priority;
  const aDue = a.dueDate;
  const bDue = b.dueDate;
  if (aDue !== bDue) {
    if (aDue && !bDue)
      return -1;
    if (!aDue && bDue)
      return 1;
    if (aDue && bDue)
      return aDue.localeCompare(bDue);
  }
  if (a.order !== b.order)
    return a.order - b.order;
  return a.createdAt - b.createdAt;
}

// gui/i18n.ts
var uk = {
  sidebarLabel: "Tasks",
  dialogTitle: "Tasks",
  dialogDescription: "Задачі проєкту: пріоритети, дедлайни, підзадачі й перевірка",
  commandTitle: "Tasks: відкрити дошку задач",
  commandDescription: "Керувати задачами проєкту: статуси, пріоритети, дедлайни, підзадачі",
  commandGroup: "Плагіни",
  close: "Закрити",
  backToProjects: "← Проєкти",
  backToBoard: "← До дошки",
  refresh: "Оновити",
  retry: "Спробувати ще",
  cancel: "Скасувати",
  save: "Зберегти",
  saveChanges: "Зберегти зміни",
  create: "Створити",
  newTask: "Нова задача",
  add: "Додати",
  delete: "Видалити",
  deleteTaskTitle: "Видалити задачу?",
  deleteTaskBody: "Задачу {id} буде видалено разом із підзадачами.",
  loading: "Завантаження…",
  loadingProjects: "Завантажую проєкти…",
  loadingBoard: "Завантажую задачі…",
  serverUnavailable: "Сервер OpenCode недоступний",
  unknownError: "Невідома помилка",
  projectsTitle: "Проєкти",
  projectsCount: "Проєктів: {count}",
  chooseProject: "Обери проєкт, щоб відкрити його дошку задач.",
  noProjects: "Немає проєктів OpenCode",
  noProjectsHint: "Додай проєкт у OpenCode — і його задачі з'являться тут.",
  noTasks: "Задач ще немає",
  noTasksHint: "Створи першу задачу для цього проєкту.",
  noSearchResults: "Нічого не знайдено",
  searchPlaceholder: "Пошук задач…",
  noSubtasks: "Підзадач і правок ще немає.",
  "status.backlog": "Беклог",
  "status.in_progress": "В роботі",
  "status.review": "На перевірці",
  "status.rework": "На доопрацюванні",
  "status.done": "Готово",
  "priority.urgent": "Urgent",
  "priority.high": "Високий",
  "priority.medium": "Середній",
  "priority.low": "Низький",
  "subtaskStatus.backlog": "До виконання",
  "subtaskStatus.in_progress": "В роботі",
  "subtaskStatus.done": "Готово",
  "kind.task": "підзадача",
  "kind.fix": "правка",
  fieldTitle: "Назва",
  fieldTitleOptional: "Назва (необов'язково)",
  fieldDescriptionRequired: "Опис (обов'язково)",
  descriptionRequired: "Опиши задачу — опис обов'язковий.",
  calendar: "Календар",
  editTask: "Редагувати задачу",
  dueNotSet: "Не встановлено",
  prevMonth: "Попередній місяць",
  nextMonth: "Наступний місяць",
  untitled: "Без назви",
  fieldDescription: "Опис",
  fieldStatus: "Статус",
  fieldPriority: "Пріоритет",
  fieldKind: "Тип",
  fieldDue: "Дедлайн",
  duePlaceholder: "РРРР-ММ-ДД",
  titlePlaceholder: "Коротка назва",
  descPlaceholder: "Що потрібно зробити? Опиши задачу…",
  applyDue: "Застосувати",
  dueToday: "Сьогодні",
  dueTomorrow: "Завтра",
  dueWeek: "+7 днів",
  dueClear: "Без дедлайну",
  overdue: "Прострочено",
  dueShort: "до {date}",
  titleRequired: "Введи назву задачі.",
  fixesRequired: "Додай хоча б одну правку (кожен рядок — окрема правка).",
  subtasksTitle: "Підзадачі та правки",
  subtasksProgress: "Підзадачі {done}/{total}",
  addSubtaskPlaceholder: "Нова підзадача або правка…",
  reviewWaiting: "Задача чекає на твою перевірку. Якщо все правильно — підтверди; якщо ні — опиши правки.",
  approveDone: "✓ Усе правильно — в Готово",
  requestChanges: "Повернути на доопрацювання",
  requestChangesHelp: "Опиши правки — кожен рядок стане окремою підзадачею-правкою.",
  fixesPlaceholder: "Що треба виправити… (кожен рядок — окрема правка)",
  sendFixes: "Надіслати на доопрацювання",
  reworkHint: "Правки виконуються по одній. Коли всі готові, задача автоматично повернеться на перевірку.",
  activityTitle: "Історія",
  "actor.user": "ви",
  "actor.agent": "агент",
  "actor.system": "система",
  "activity.created": "створено",
  "activity.updated": "оновлено: {note}",
  "activity.status": "статус: {from} → {to}{note}",
  "activity.priority": "пріоритет: {from} → {to}",
  "activity.due": "дедлайн: {from} → {to}",
  "activity.subtaskAdded": "додано {subtask}",
  "activity.subtaskStatus": "{subtask}: {from} → {to}",
  "activity.subtaskRemoved": "видалено {subtask}",
  "activity.reviewRequested": "запитано доопрацювання ({count})",
  noDueShort: "без дедлайну",
  "note.title": "назва",
  "note.description": "опис",
  "note.manual": "вручну",
  "note.approved by user": "підтверджено користувачем",
  "note.all fixes done": "усі правки виконано",
  "note.changes requested": "запит на доопрацювання",
  "note.review changes requested": "запит на доопрацювання",
  "note.open subtask added": "додано відкриту підзадачу",
  "note.open subtask": "відкриту підзадачу знову відкрито",
  "note.subtask started": "підзадачу розпочато"
};
var en = {
  sidebarLabel: "Tasks",
  dialogTitle: "Tasks",
  dialogDescription: "Project tasks with priorities, due dates, subtasks and review",
  commandTitle: "Tasks: open task board",
  commandDescription: "Manage project tasks: statuses, priorities, due dates, subtasks",
  commandGroup: "Plugins",
  close: "Close",
  backToProjects: "← Projects",
  backToBoard: "← Board",
  refresh: "Refresh",
  retry: "Try again",
  cancel: "Cancel",
  save: "Save",
  saveChanges: "Save changes",
  create: "Create",
  newTask: "New task",
  add: "Add",
  delete: "Delete",
  deleteTaskTitle: "Delete task?",
  deleteTaskBody: "Task {id} will be deleted together with its subtasks.",
  loading: "Loading…",
  loadingProjects: "Loading projects…",
  loadingBoard: "Loading tasks…",
  serverUnavailable: "OpenCode server is unavailable",
  unknownError: "Unknown error",
  projectsTitle: "Projects",
  projectsCount: "Projects: {count}",
  chooseProject: "Choose a project to open its task board.",
  noProjects: "No OpenCode projects",
  noProjectsHint: "Add a project in OpenCode and its tasks will appear here.",
  noTasks: "No tasks yet",
  noTasksHint: "Create the first task for this project.",
  noSearchResults: "Nothing found",
  searchPlaceholder: "Search tasks…",
  noSubtasks: "No subtasks or fixes yet.",
  "status.backlog": "Backlog",
  "status.in_progress": "In progress",
  "status.review": "In review",
  "status.rework": "Needs rework",
  "status.done": "Done",
  "priority.urgent": "Urgent",
  "priority.high": "High",
  "priority.medium": "Medium",
  "priority.low": "Low",
  "subtaskStatus.backlog": "To do",
  "subtaskStatus.in_progress": "In progress",
  "subtaskStatus.done": "Done",
  "kind.task": "subtask",
  "kind.fix": "fix",
  fieldTitle: "Title",
  fieldTitleOptional: "Title (optional)",
  fieldDescriptionRequired: "Description (required)",
  descriptionRequired: "Describe the task — description is required.",
  calendar: "Calendar",
  editTask: "Edit task",
  dueNotSet: "Not set",
  prevMonth: "Previous month",
  nextMonth: "Next month",
  untitled: "Untitled",
  fieldDescription: "Description",
  fieldStatus: "Status",
  fieldPriority: "Priority",
  fieldKind: "Kind",
  fieldDue: "Due date",
  duePlaceholder: "YYYY-MM-DD",
  titlePlaceholder: "Short title",
  descPlaceholder: "What needs to be done? Describe the task…",
  applyDue: "Apply",
  dueToday: "Today",
  dueTomorrow: "Tomorrow",
  dueWeek: "+7 days",
  dueClear: "No due date",
  overdue: "Overdue",
  dueShort: "due {date}",
  titleRequired: "Enter a task title.",
  fixesRequired: "Add at least one fix (each line is a separate fix).",
  subtasksTitle: "Subtasks & fixes",
  subtasksProgress: "Subtasks {done}/{total}",
  addSubtaskPlaceholder: "New subtask or fix…",
  reviewWaiting: "This task is waiting for your review. Approve it if everything is right, or describe fixes.",
  approveDone: "✓ Looks good — Done",
  requestChanges: "Request changes",
  requestChangesHelp: "Describe the fixes — each line becomes a separate fix subtask.",
  fixesPlaceholder: "What needs fixing… (each line is a separate fix)",
  sendFixes: "Send to rework",
  reworkHint: "Fixes are done one at a time. When all are done, the task returns to review automatically.",
  activityTitle: "Activity",
  "actor.user": "you",
  "actor.agent": "agent",
  "actor.system": "system",
  "activity.created": "created",
  "activity.updated": "updated: {note}",
  "activity.status": "status: {from} → {to}{note}",
  "activity.priority": "priority: {from} → {to}",
  "activity.due": "due date: {from} → {to}",
  "activity.subtaskAdded": "added {subtask}",
  "activity.subtaskStatus": "{subtask}: {from} → {to}",
  "activity.subtaskRemoved": "removed {subtask}",
  "activity.reviewRequested": "changes requested ({count})",
  noDueShort: "no due date",
  "note.title": "title",
  "note.description": "description",
  "note.manual": "manual",
  "note.approved by user": "approved by user",
  "note.all fixes done": "all fixes done",
  "note.changes requested": "changes requested",
  "note.review changes requested": "changes requested",
  "note.open subtask added": "open subtask added",
  "note.open subtask": "open subtask reopened",
  "note.subtask started": "subtask started"
};
var dictionaries = { uk, en };
function normalizeLanguage(value) {
  if (!value)
    return "en";
  return value.toLowerCase().startsWith("uk") || value.toLowerCase().startsWith("ua") ? "uk" : "en";
}
function translate(language, key, vars) {
  let text = dictionaries[language][key] ?? dictionaries.en[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}

// gui/init.ts
var RPC_ID = "opencode-todo-flow";
var DIALOG_ID = "todo";
var currentLanguage = "en";
function t(key, vars) {
  return translate(currentLanguage, key, vars);
}
var STATUS_GROUPS = ["in_progress", "review", "rework", "backlog", "done"];
var NOTE_KEYS = {
  title: "note.title",
  description: "note.description",
  manual: "note.manual",
  "approved by user": "note.approved by user",
  "all fixes done": "note.all fixes done",
  "changes requested": "note.changes requested",
  "review changes requested": "note.review changes requested",
  "open subtask added": "note.open subtask added",
  "open subtask": "note.open subtask",
  "subtask started": "note.subtask started"
};
function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}
function pathBase(path) {
  const trimmed = path.replace(/[\\/]+$/, "");
  const index = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  return index >= 0 ? trimmed.slice(index + 1) : trimmed;
}
function pad2(value) {
  return value < 10 ? "0" + String(value) : String(value);
}
function todayStr() {
  const now = new Date;
  return String(now.getFullYear()) + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate());
}
function formatDate(value) {
  const parts = value.split("-");
  if (parts.length !== 3)
    return value;
  return parts[2] + "." + parts[1] + "." + parts[0];
}
var UK_MONTHS = [
  "Січень",
  "Лютий",
  "Березень",
  "Квітень",
  "Травень",
  "Червень",
  "Липень",
  "Серпень",
  "Вересень",
  "Жовтень",
  "Листопад",
  "Грудень"
];
var EN_MONTHS = [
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
  "December"
];
function taskHeadingText(task2) {
  if (task2.title.trim())
    return task2.title.trim();
  const firstLine = task2.description.split(/\r?\n/).find((line) => line.trim()) ?? "";
  return firstLine.trim() || t("untitled");
}
function descriptionPreview(description) {
  const compact = description.replace(/\s+/g, " ").trim();
  return compact.length > 140 ? compact.slice(0, 137) + "…" : compact;
}
function monthKeyFromDate(value) {
  return value && /^\d{4}-\d{2}/.test(value) ? value.slice(0, 7) : todayStr().slice(0, 7);
}
function shiftMonth(monthKey, delta) {
  const [yearText, monthText] = monthKey.split("-");
  const year = Number(yearText) || new Date().getFullYear();
  const month = Number(monthText) || 1;
  const date = new Date(year, month - 1 + delta, 1);
  return String(date.getFullYear()) + "-" + pad2(date.getMonth() + 1);
}
function dateFromParts(year, month, day) {
  return String(year) + "-" + pad2(month) + "-" + pad2(day);
}
function monthLabel(monthKey) {
  const [yearText, monthText] = monthKey.split("-");
  const year = Number(yearText) || new Date().getFullYear();
  const month = Number(monthText) || 1;
  const names = currentLanguage === "uk" ? UK_MONTHS : EN_MONTHS;
  return (names[month - 1] ?? String(month)) + " " + String(year);
}
function formatActivityTime(at) {
  const date = new Date(at);
  const today = todayStr();
  const day = String(date.getFullYear()) + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate());
  const clock = pad2(date.getHours()) + ":" + pad2(date.getMinutes());
  if (day === today)
    return clock;
  return pad2(date.getDate()) + "." + pad2(date.getMonth() + 1) + " " + clock;
}
function statusLabel(value) {
  if (value && STATUSES.includes(value)) {
    return t("status." + value);
  }
  return value || "";
}
function subtaskStatusLabel(value) {
  if (value === "backlog" || value === "in_progress" || value === "done") {
    return t("subtaskStatus." + value);
  }
  return value || "";
}
function priorityLabel(value) {
  if (value && PRIORITIES.includes(value)) {
    return t("priority." + value);
  }
  return value || "";
}
function kindLabel(kind) {
  return t(kind === "fix" ? "kind.fix" : "kind.task");
}
function priorityColor(priority) {
  if (priority === "urgent")
    return "status-danger";
  if (priority === "high")
    return "status-warning";
  if (priority === "medium")
    return "accent";
  return "text-weak";
}
function statusColor(status) {
  if (status === "in_progress")
    return "accent";
  if (status === "review")
    return "status-info";
  if (status === "rework")
    return "status-warning";
  if (status === "done")
    return "status-success";
  return "text-weak";
}
var ICON = {
  backlog: "opencode-todo-flow:tf-backlog",
  inProgress: "opencode-todo-flow:tf-in-progress",
  review: "opencode-todo-flow:tf-review",
  rework: "opencode-todo-flow:tf-rework",
  done: "opencode-todo-flow:tf-done",
  urgent: "opencode-todo-flow:tf-urgent",
  high: "opencode-todo-flow:tf-high",
  medium: "opencode-todo-flow:tf-medium",
  low: "opencode-todo-flow:tf-low",
  calendar: "opencode-todo-flow:tf-calendar",
  edit: "opencode-todo-flow:tf-edit",
  trash: "opencode-todo-flow:tf-trash",
  arrowLeft: "opencode-todo-flow:tf-arrow-left",
  arrowRight: "opencode-todo-flow:tf-arrow-right"
};
var STATUS_ICONS = {
  backlog: { icon: ICON.backlog, color: "text-weak" },
  in_progress: { icon: ICON.inProgress, color: "status-info" },
  review: { icon: ICON.review, color: "status-warning" },
  rework: { icon: ICON.rework, color: "status-danger" },
  done: { icon: ICON.done, color: "status-success" }
};
var PRIORITY_ICONS = {
  urgent: { icon: ICON.urgent, color: "status-danger" },
  high: { icon: ICON.high, color: "text-weak" },
  medium: { icon: ICON.medium, color: "text-weak" },
  low: { icon: ICON.low, color: "text-weak" }
};
function kindColor(kind) {
  return kind === "fix" ? "status-warning" : "status-info";
}
function mainStatusItems() {
  return STATUSES.map((value) => ({ value, ...STATUS_ICONS[value], label: statusLabel(value) }));
}
function priorityItems() {
  return PRIORITIES.map((value) => ({ value, ...PRIORITY_ICONS[value], label: priorityLabel(value) }));
}
function noteLabel(note) {
  if (!note)
    return "";
  const key = NOTE_KEYS[note];
  return key ? t(key) : note;
}
var init_default = plugin.defineWindow((ctx) => {
  const Server = ctx.GetService("Server");
  const Dialog = ctx.GetService("Dialog");
  const Sessions = ctx.GetService("Sessions");
  const App = ctx.GetService("App");
  const changed = ctx.CreateSignal();
  const searchEditor = ctx.CreateEditor("");
  const taskTitleEditor = ctx.CreateEditor("");
  const taskDescEditor = ctx.CreateEditor("");
  const fixesEditor = ctx.CreateEditor("");
  const newTitleEditor = ctx.CreateEditor("");
  const newDescEditor = ctx.CreateEditor("");
  const newSubtaskEditor = ctx.CreateEditor("");
  currentLanguage = normalizeLanguage(typeof App.Locale === "function" ? App.Locale() : "en");
  let screen = "projects";
  let selectedProject = null;
  let selectedTaskId = null;
  let projects = [];
  let projectsLoading = false;
  let projectsError = "";
  let projectsAttempt = 0;
  let board = null;
  let boardLoading = false;
  let boardError = "";
  let boardAttempt = 0;
  let searchText = "";
  let searchTimer = null;
  let refreshTimer = null;
  let busy = false;
  let taskError = "";
  let doneOpen = false;
  let showFixes = false;
  let createStatus = "backlog";
  let createPriority = "medium";
  let createDueDate = todayStr();
  let createCalendarOpen = false;
  let createCalMonth = todayStr().slice(0, 7);
  let editingTask = false;
  let editStatus = "backlog";
  let editPriority = "medium";
  let editDueDate = todayStr();
  let taskCalendarOpen = false;
  let taskCalMonth = todayStr().slice(0, 7);
  let newSubtaskKind = "task";
  let lastTaskUpdatedAt = 0;
  let sidebarContribution = null;
  let badgeCount = 0;
  let badgeAttempt = 0;
  let badgeRefreshTimer = null;
  function fire() {
    changed.Fire();
  }
  function dialogVersion() {
    const editors = [
      searchEditor,
      taskTitleEditor,
      taskDescEditor,
      fixesEditor,
      newTitleEditor,
      newDescEditor,
      newSubtaskEditor
    ];
    return String(changed.Version()) + ":" + editors.map((editor) => String(editor.Version())).join(":");
  }
  try {
    App.LocaleChanged.Connect(() => {
      const next = normalizeLanguage(typeof App.Locale === "function" ? App.Locale() : "en");
      if (next !== currentLanguage) {
        currentLanguage = next;
        fire();
        sidebarContribution?.Refresh();
      }
    });
  } catch {}
  searchEditor.Changed.Connect(() => {
    if (searchTimer) {
      try {
        searchTimer.cancel();
      } catch {}
      searchTimer = null;
    }
    searchTimer = task.delay(0.12, () => {
      searchTimer = null;
      const next = searchEditor.Text().trim().toLowerCase();
      if (next !== searchText) {
        searchText = next;
        fire();
      }
    });
  });
  if (typeof ctx.Disposing?.Connect === "function") {
    ctx.Disposing.Connect(() => {
      for (const handle of [searchTimer, refreshTimer, badgeRefreshTimer]) {
        if (!handle)
          continue;
        try {
          handle.cancel();
        } catch {}
      }
      searchTimer = null;
      refreshTimer = null;
      badgeRefreshTimer = null;
    });
  }
  function rpcOutput(res) {
    const raw = res && res.json && typeof res.json === "object" ? res.json : null;
    if (raw && raw.output && typeof raw.output === "object")
      return raw.output;
    return raw;
  }
  function rpcError(res) {
    let detail = res && res.error ? String(res.error) : "";
    const body = res ? res.json : null;
    if (!detail && body && typeof body === "object") {
      const record = body;
      if (record.message)
        detail = String(record.message);
      else if (record.error)
        detail = String(record.error);
    }
    if (!detail && res && res.text)
      detail = String(res.text).slice(0, 300);
    const status = res && res.status > 0 ? "HTTP " + String(res.status) : "";
    const text = status && detail ? status + ": " + detail : status || detail || t("unknownError");
    if (res && (res.status === 404 || res.status === 405 || res.status === 501)) {
      return text + " — сервер плагіна недоступний; перевір, що плагін opencode-todo-flow завантажено.";
    }
    return text;
  }
  async function callRpc(method, input) {
    if (!Server.IsLive())
      throw new Error(t("serverUnavailable"));
    const res = await Server.RpcAsync(RPC_ID, method, input);
    const output = res && res.ok ? rpcOutput(res) : null;
    if (!res || !res.ok || !output)
      throw new Error(rpcError(res));
    return output;
  }
  function projectMeta(project) {
    return {
      projectId: project.id,
      projectName: project.name,
      projectDirectory: project.directory
    };
  }
  function currentRoutedProjectId() {
    try {
      const routed = Sessions.Routed();
      if (routed && typeof routed.directory === "string" && routed.directory) {
        return typeof routed.projectId === "string" && routed.projectId ? routed.projectId : "dir:" + routed.directory;
      }
    } catch {}
    return null;
  }
  function refreshBadge() {
    const attempt = ++badgeAttempt;
    const projectId = currentRoutedProjectId();
    task.spawn(async () => {
      try {
        if (!Server.IsLive())
          return;
        const out = await callRpc("projects", {});
        if (attempt !== badgeAttempt)
          return;
        const summaries = Array.isArray(out.projects) ? out.projects : [];
        let next = 0;
        for (const summary of summaries) {
          if (projectId && summary?.projectId !== projectId)
            continue;
          const count = summary?.counts?.backlog;
          next += typeof count === "number" && Number.isFinite(count) ? count : 0;
        }
        if (next !== badgeCount) {
          badgeCount = next;
          sidebarContribution?.Refresh();
        }
      } catch {}
    });
  }
  function scheduleBadgeRefresh() {
    if (badgeRefreshTimer) {
      try {
        badgeRefreshTimer.cancel();
      } catch {}
      badgeRefreshTimer = null;
    }
    badgeRefreshTimer = task.delay(0.18, () => {
      badgeRefreshTimer = null;
      refreshBadge();
    });
  }
  function mergeProjects(apiProjects, summaries) {
    const map = new Map;
    for (const raw of apiProjects) {
      if (!raw || typeof raw !== "object")
        continue;
      const id = typeof raw.id === "string" ? raw.id : "";
      if (!id)
        continue;
      const directory = typeof raw.canonical === "string" ? raw.canonical : typeof raw.directory === "string" ? raw.directory : "";
      const apiName = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "";
      const time = raw.time && typeof raw.time === "object" ? raw.time : {};
      const activeAt = typeof time.active === "number" ? time.active : typeof time.updated === "number" ? time.updated : 0;
      map.set(id, {
        id,
        name: apiName || pathBase(directory) || id,
        directory,
        activeAt,
        sortAt: activeAt
      });
    }
    for (const raw of summaries) {
      if (!raw || typeof raw !== "object")
        continue;
      const id = typeof raw.projectId === "string" ? raw.projectId : "";
      if (!id)
        continue;
      const existing = map.get(id);
      const directory = typeof raw.directory === "string" && raw.directory ? raw.directory : existing?.directory ?? "";
      const rawName = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "";
      const counts = raw.counts && typeof raw.counts === "object" ? raw.counts : existing?.counts;
      map.set(id, {
        id,
        name: existing?.name || rawName || pathBase(directory) || id,
        directory,
        counts,
        openCount: typeof raw.openCount === "number" ? raw.openCount : existing?.openCount,
        total: typeof raw.total === "number" ? raw.total : existing?.total,
        updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : existing?.updatedAt,
        activeAt: existing?.activeAt,
        sortAt: existing?.sortAt || (typeof raw.updatedAt === "number" ? raw.updatedAt : 0)
      });
    }
    return [...map.values()].sort((a, b) => {
      const timeDiff = (b.sortAt || 0) - (a.sortAt || 0);
      if (timeDiff !== 0)
        return timeDiff;
      return a.name.localeCompare(b.name);
    });
  }
  function loadProjects(quiet = false) {
    const attempt = ++projectsAttempt;
    if (!quiet)
      projectsLoading = true;
    projectsError = "";
    fire();
    task.spawn(async () => {
      let summaries = [];
      let rpcErrorText = "";
      try {
        const out = await callRpc("projects", {});
        summaries = Array.isArray(out.projects) ? out.projects : [];
      } catch (error) {
        rpcErrorText = errorText(error);
      }
      let apiProjects = [];
      try {
        const res = await Server.RequestAsync("GET", "/api/project");
        if (res && res.ok) {
          const json = res.json;
          if (Array.isArray(json))
            apiProjects = json;
          else if (json && Array.isArray(json.data))
            apiProjects = json.data;
          else if (json && Array.isArray(json.projects))
            apiProjects = json.projects;
        }
      } catch {}
      if (attempt !== projectsAttempt)
        return;
      const merged = mergeProjects(apiProjects, summaries);
      projects = merged;
      projectsLoading = false;
      projectsError = merged.length === 0 ? rpcErrorText : "";
      if (selectedProject) {
        const match = merged.find((project) => project.id === selectedProject?.id);
        if (match && (match.name !== selectedProject.name || match.directory !== selectedProject.directory)) {
          selectedProject = { ...selectedProject, name: match.name, directory: match.directory };
        }
      }
      fire();
    });
  }
  function selectedTask() {
    if (!board || !selectedTaskId)
      return null;
    return board.tasks.find((task2) => task2.id === selectedTaskId) ?? null;
  }
  function syncEditorsIfTaskChanged() {
    if (screen !== "task" || !editingTask)
      return;
    const task2 = selectedTask();
    if (!task2)
      return;
    if (task2.updatedAt === lastTaskUpdatedAt)
      return;
    if (!taskTitleEditor.Focused())
      taskTitleEditor.SetText(task2.title);
    if (!taskDescEditor.Focused())
      taskDescEditor.SetText(task2.description);
    lastTaskUpdatedAt = task2.updatedAt;
  }
  function loadBoard(project, quiet = false) {
    const attempt = ++boardAttempt;
    if (!quiet)
      boardLoading = true;
    boardError = "";
    fire();
    task.spawn(async () => {
      try {
        const out = await callRpc("board", projectMeta(project));
        if (attempt !== boardAttempt)
          return;
        if (out && typeof out.error === "string" && out.error && !out.board)
          throw new Error(out.error);
        board = out.board;
        boardLoading = false;
        boardError = "";
        syncEditorsIfTaskChanged();
        fire();
      } catch (error) {
        if (attempt !== boardAttempt)
          return;
        boardLoading = false;
        boardError = errorText(error);
        fire();
      }
    });
  }
  function rememberTaskBaseline() {
    if (screen !== "task")
      return;
    const task2 = selectedTask();
    if (task2)
      lastTaskUpdatedAt = task2.updatedAt;
  }
  function applyMutationBoard(next) {
    board = next;
    boardLoading = false;
    boardError = "";
    if (selectedTaskId && !next.tasks.some((task2) => task2.id === selectedTaskId)) {
      selectedTaskId = null;
      editingTask = false;
      if (screen === "task")
        screen = "board";
    }
    rememberTaskBaseline();
    fire();
  }
  async function applyMutation(method, input) {
    if (busy || !selectedProject)
      return null;
    busy = true;
    taskError = "";
    fire();
    try {
      const out = await callRpc(method, { ...input, ...projectMeta(selectedProject) });
      if (!out || out.ok !== true || !out.board) {
        throw new Error(typeof out?.error === "string" && out.error ? out.error : t("unknownError"));
      }
      const next = out.board;
      applyMutationBoard(next);
      scheduleBadgeRefresh();
      return next;
    } catch (error) {
      taskError = errorText(error);
      return null;
    } finally {
      busy = false;
      fire();
    }
  }
  function openTodo() {
    taskError = "";
    boardError = "";
    searchEditor.SetText("");
    searchText = "";
    let routed = null;
    try {
      routed = Sessions.Routed();
    } catch {
      routed = null;
    }
    if (routed && typeof routed.directory === "string" && routed.directory) {
      const id = typeof routed.projectId === "string" && routed.projectId ? routed.projectId : "dir:" + routed.directory;
      selectedProject = {
        id,
        name: pathBase(routed.directory) || id,
        directory: routed.directory
      };
      screen = "board";
      selectedTaskId = null;
      board = null;
      boardLoading = true;
      Dialog.Open(DIALOG_ID);
      fire();
      loadBoard(selectedProject);
      loadProjects(true);
    } else {
      selectedProject = null;
      screen = "projects";
      selectedTaskId = null;
      board = null;
      boardLoading = false;
      Dialog.Open(DIALOG_ID);
      fire();
      loadProjects(false);
    }
  }
  function openProject(project) {
    selectedProject = project;
    screen = "board";
    selectedTaskId = null;
    board = null;
    boardLoading = true;
    boardError = "";
    taskError = "";
    doneOpen = false;
    searchEditor.SetText("");
    searchText = "";
    fire();
    loadBoard(project);
  }
  function backToProjects() {
    screen = "projects";
    projectsError = "";
    taskError = "";
    boardError = "";
    fire();
    loadProjects(true);
  }
  function backToBoard() {
    screen = "board";
    taskError = "";
    editingTask = false;
    taskCalendarOpen = false;
    fire();
    if (selectedProject)
      loadBoard(selectedProject, true);
  }
  function openCreate() {
    screen = "create";
    taskError = "";
    createStatus = "backlog";
    createPriority = "medium";
    createDueDate = todayStr();
    createCalendarOpen = false;
    createCalMonth = monthKeyFromDate(todayStr());
    newTitleEditor.SetText("");
    newDescEditor.SetText("");
    fire();
  }
  function openTask(taskId) {
    const task2 = board?.tasks.find((item) => item.id === taskId);
    if (!task2)
      return;
    selectedTaskId = task2.id;
    screen = "task";
    taskError = "";
    showFixes = false;
    editingTask = false;
    taskCalendarOpen = false;
    taskCalMonth = monthKeyFromDate(task2.dueDate ?? todayStr());
    editStatus = task2.status;
    editPriority = task2.priority;
    editDueDate = task2.dueDate ?? "";
    taskTitleEditor.SetText(task2.title);
    taskDescEditor.SetText(task2.description);
    fixesEditor.SetText("");
    lastTaskUpdatedAt = task2.updatedAt;
    fire();
  }
  function startEditTask() {
    const task2 = selectedTask();
    if (!task2)
      return;
    editingTask = true;
    taskError = "";
    taskCalendarOpen = false;
    editStatus = task2.status;
    editPriority = task2.priority;
    editDueDate = task2.dueDate ?? "";
    taskCalMonth = monthKeyFromDate(editDueDate || todayStr());
    taskTitleEditor.SetText(task2.title);
    taskDescEditor.SetText(task2.description);
    lastTaskUpdatedAt = task2.updatedAt;
    fire();
  }
  function cancelEditTask() {
    editingTask = false;
    taskError = "";
    taskCalendarOpen = false;
    fire();
  }
  async function createTaskFromDraft() {
    const description = newDescEditor.Text().trim();
    if (!description) {
      taskError = t("descriptionRequired");
      fire();
      return;
    }
    const title = newTitleEditor.Text().trim();
    const next = await applyMutation("createTask", {
      title,
      description,
      priority: createPriority,
      dueDate: createDueDate || todayStr(),
      status: createStatus
    });
    if (!next)
      return;
    screen = "board";
    taskError = "";
    selectedTaskId = null;
    newTitleEditor.SetText("");
    newDescEditor.SetText("");
    createStatus = "backlog";
    createPriority = "medium";
    createDueDate = todayStr();
    createCalendarOpen = false;
    fire();
  }
  async function saveTaskDetails() {
    const task2 = selectedTask();
    if (!task2 || !editingTask)
      return;
    const description = taskDescEditor.Text().trim();
    if (!description) {
      taskError = t("descriptionRequired");
      fire();
      return;
    }
    const title = taskTitleEditor.Text().trim();
    const next = await applyMutation("updateTask", {
      id: task2.id,
      title,
      description,
      status: editStatus,
      priority: editPriority,
      dueDate: editDueDate
    });
    if (!next)
      return;
    editingTask = false;
    taskCalendarOpen = false;
    const updated = selectedTask();
    if (updated) {
      taskTitleEditor.SetText(updated.title);
      taskDescEditor.SetText(updated.description);
      editStatus = updated.status;
      editPriority = updated.priority;
      editDueDate = updated.dueDate ?? "";
    }
    fire();
  }
  async function approveCurrent() {
    const task2 = selectedTask();
    if (!task2)
      return;
    const next = await applyMutation("updateTask", { id: task2.id, status: "done" });
    if (next) {
      showFixes = false;
      fire();
    }
  }
  function openFixesComposer() {
    showFixes = true;
    taskError = "";
    fixesEditor.SetText("");
    fire();
  }
  async function sendFixes() {
    const task2 = selectedTask();
    if (!task2)
      return;
    const fixes = fixesEditor.Text().split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0);
    if (fixes.length === 0) {
      taskError = t("fixesRequired");
      fire();
      return;
    }
    const next = await applyMutation("requestChanges", { taskId: task2.id, fixes });
    if (!next)
      return;
    fixesEditor.SetText("");
    showFixes = false;
    fire();
  }
  async function addSubtaskFromEditor() {
    const task2 = selectedTask();
    if (!task2)
      return;
    const title = newSubtaskEditor.Text().trim();
    if (!title) {
      taskError = t("titleRequired");
      fire();
      return;
    }
    const next = await applyMutation("addSubtask", {
      taskId: task2.id,
      title,
      kind: newSubtaskKind
    });
    if (!next)
      return;
    newSubtaskEditor.SetText("");
    fire();
  }
  async function changeSubtaskStatus(subtaskId, status) {
    const task2 = selectedTask();
    if (!task2)
      return;
    await applyMutation("updateSubtask", { taskId: task2.id, subtaskId, status });
  }
  async function deleteSubtaskAction(subtaskId) {
    const task2 = selectedTask();
    if (!task2)
      return;
    await applyMutation("deleteSubtask", { taskId: task2.id, subtaskId });
  }
  async function deleteCurrentTask() {
    const task2 = selectedTask();
    if (!task2)
      return;
    let confirmed = false;
    try {
      confirmed = await Dialog.ConfirmAsync({
        title: t("deleteTaskTitle"),
        body: t("deleteTaskBody", { id: task2.id }),
        confirmLabel: t("delete"),
        cancelLabel: t("cancel"),
        destructive: true
      });
    } catch {
      confirmed = false;
    }
    if (!confirmed)
      return;
    const next = await applyMutation("deleteTask", { id: task2.id });
    if (!next)
      return;
    selectedTaskId = null;
    screen = "board";
    taskError = "";
    fire();
  }
  function chip(key, label, color = "text-weak", fill = "surface-1") {
    return ui.row({ key, fill, border: "border-weak", borderWidth: 1, radius: 999, px: 8, py: 2, align: "center" }, [ui.text(label, { key: key + "-t", size: 11, color, weight: "medium" })]);
  }
  function errorBanner(view, key, message, retry) {
    return ui.row({
      key,
      w: "full",
      fill: "status-danger-bg",
      border: "border-weak",
      radius: 10,
      pad: 10,
      gap: 8,
      align: "center",
      wrap: true
    }, [
      ui.text(message, {
        key: key + "-msg",
        size: 12,
        color: "status-danger",
        wrap: true,
        grow: 1,
        minW: 160
      }),
      retry ? ui.button({
        key: key + "-retry",
        text: t("retry"),
        variant: "outline",
        size: "small",
        onPress: view.Handler(retry)
      }) : null
    ]);
  }
  function loadingBlock(key, label) {
    return ui.col({ key, w: "full", center: true, gap: 10, pad: 28 }, [
      ui.loader({ key: key + "-spinner" }),
      ui.text(label, { key: key + "-text", size: 12, color: "text-weak" })
    ]);
  }
  function emptyBlock(key, title, hint, action) {
    return ui.col({ key, w: "full", center: true, gap: 8, pad: 24 }, [
      ui.text(title, { key: key + "-title", size: 14, weight: "semibold", color: "text-strong" }),
      ui.text(hint, { key: key + "-hint", size: 12, color: "text-weak", textAlign: "center", wrap: true }),
      action ?? null
    ]);
  }
  function fieldLabel(key, label) {
    return ui.text(label, { key, size: 11, color: "text-weak", weight: "medium" });
  }
  function iconButton(view, key, options) {
    const size = options.size ?? 32;
    const selected = options.selected === true;
    const props = {
      key,
      w: size,
      h: size,
      center: true,
      radius: 8,
      focusable: true,
      role: "button",
      label: options.label,
      help: options.label,
      helpSide: "top",
      hover: "surface-hover",
      press: "surface-press",
      border: selected ? "border-strong" : "border-weak",
      borderWidth: 1,
      ...selected ? { fill: "surface-selected" } : {},
      ...options.disabled ? { disabled: true } : {},
      onPress: view.Handler(async () => {
        if (!options.disabled)
          await options.onPress();
      })
    };
    return ui.row(props, [
      ui.icon(options.icon, {
        key: key + "-icon",
        size: options.iconSize ?? 17,
        color: options.color ?? "icon-base"
      })
    ]);
  }
  function iconChoices(view, keyPrefix, items, current, disabled, onSelect) {
    return ui.row({ key: keyPrefix, gap: 6, align: "center" }, items.map((item) => iconButton(view, keyPrefix + "-" + item.value, {
      icon: item.icon,
      color: item.color,
      label: item.label,
      selected: item.value === current,
      disabled,
      onPress: async () => {
        if (item.value !== current)
          await onSelect(item.value);
      }
    })));
  }
  function textChoiceButton(view, key, options) {
    return ui.row({
      key,
      role: "button",
      focusable: true,
      label: options.label,
      gap: 4,
      align: "center",
      px: 8,
      py: 4,
      radius: 8,
      border: options.selected ? "border-strong" : "border-weak",
      borderWidth: 1,
      ...options.selected ? { fill: "surface-selected" } : {},
      hover: "surface-hover",
      press: "surface-press",
      ...options.disabled ? { disabled: true } : {},
      onPress: view.Handler(async () => {
        if (!options.disabled)
          await options.onPress();
      })
    }, [
      ui.text(options.label, {
        key: key + "-t",
        size: 12,
        color: options.color,
        weight: options.selected ? "semibold" : "medium"
      })
    ]);
  }
  function renderCalendar(view, keyPrefix, monthKey, selected, disabled, onPick, onChangeMonth) {
    const [yearText, monthText] = monthKey.split("-");
    const year = Number(yearText) || new Date().getFullYear();
    const month = Number(monthText) || 1;
    const firstDay = new Date(year, month - 1, 1);
    const daysInMonth = new Date(year, month, 0).getDate();
    const offset = (firstDay.getDay() + 6) % 7;
    const weekdays = currentLanguage === "uk" ? ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"] : ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
    const totalCells = offset + daysInMonth;
    const rowCount = Math.ceil(totalCells / 7);
    const today = todayStr();
    const rows = [];
    for (let rowIndex = 0;rowIndex < rowCount; rowIndex += 1) {
      const cells = [];
      for (let col = 0;col < 7; col += 1) {
        const day = rowIndex * 7 + col - offset + 1;
        if (day < 1 || day > daysInMonth) {
          cells.push(ui.row({ key: keyPrefix + "-empty-" + String(rowIndex) + "-" + String(col), w: 34, h: 30 }));
          continue;
        }
        const value = dateFromParts(year, month, day);
        const isSelected = value === selected;
        const isToday = value === today;
        const dayProps = {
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
          border: isSelected || isToday ? "accent" : "border-weak",
          borderWidth: isSelected || isToday ? 2 : 1,
          ...isSelected ? { fill: "accent" } : isToday ? { fill: "accent-subtle" } : {},
          ...isToday ? { help: t("dueToday"), helpSide: "top" } : {},
          ...disabled ? { disabled: true } : {},
          onPress: view.Handler(async () => {
            if (!disabled)
              await onPick(value);
          })
        };
        cells.push(ui.row(dayProps, [
          ui.text(String(day), {
            key: keyPrefix + "-daytext-" + value,
            size: 11,
            weight: isSelected || isToday ? "bold" : "regular",
            color: isSelected ? "text-on-accent" : isToday ? "text-interactive" : "text-base",
            tabular: true
          })
        ]));
      }
      rows.push(ui.row({ key: keyPrefix + "-week-" + String(rowIndex), gap: 4, w: "full" }, cells));
    }
    return ui.col({
      key: keyPrefix + "-root",
      gap: 6,
      w: "full",
      fill: "surface-1",
      border: "border-weak",
      borderWidth: 1,
      radius: 10,
      pad: 10
    }, [
      ui.row({ key: keyPrefix + "-head", gap: 6, align: "center", w: "full" }, [
        iconButton(view, keyPrefix + "-prev", {
          icon: ICON.arrowLeft,
          label: t("prevMonth"),
          color: "text-weak",
          size: 28,
          iconSize: 15,
          disabled,
          onPress: () => onChangeMonth(shiftMonth(monthKey, -1))
        }),
        ui.text(monthLabel(monthKey), {
          key: keyPrefix + "-label",
          size: 12,
          weight: "semibold",
          color: "text-strong",
          grow: 1,
          textAlign: "center"
        }),
        iconButton(view, keyPrefix + "-next", {
          icon: ICON.arrowRight,
          label: t("nextMonth"),
          color: "text-weak",
          size: 28,
          iconSize: 15,
          disabled,
          onPress: () => onChangeMonth(shiftMonth(monthKey, 1))
        })
      ]),
      ui.row({ key: keyPrefix + "-weekdays", gap: 4, w: "full" }, weekdays.map((name, index) => ui.text(name, {
        key: keyPrefix + "-wd-" + String(index),
        size: 10,
        color: "text-weaker",
        w: 34,
        textAlign: "center"
      }))),
      ...rows
    ]);
  }
  function renderTaskControls(view, keyPrefix, values, disabled, calendarOpen, calendarMonth, handlers) {
    return ui.col({ key: keyPrefix + "-wrap", gap: 12, w: "full" }, [
      ui.row({ key: keyPrefix + "-row", gap: 18, align: "start", wrap: true, w: "full" }, [
        ui.col({ key: keyPrefix + "-status-group", gap: 6, align: "start" }, [
          fieldLabel(keyPrefix + "-status-label", t("fieldStatus")),
          iconChoices(view, keyPrefix + "-status", mainStatusItems(), values.status, disabled, (value) => handlers.onStatus(value))
        ]),
        ui.col({ key: keyPrefix + "-priority-group", gap: 6, align: "start" }, [
          fieldLabel(keyPrefix + "-priority-label", t("fieldPriority")),
          iconChoices(view, keyPrefix + "-priority", priorityItems(), values.priority, disabled, (value) => handlers.onPriority(value))
        ]),
        ui.col({ key: keyPrefix + "-due-group", gap: 6, align: "start" }, [
          fieldLabel(keyPrefix + "-due-label", t("fieldDue")),
          ui.row({
            key: keyPrefix + "-due-btn",
            role: "button",
            focusable: true,
            label: (values.dueDate ? formatDate(values.dueDate) : t("dueNotSet")) + " · " + t("calendar"),
            help: t("calendar"),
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
            ...disabled ? { disabled: true } : {},
            onPress: view.Handler(async () => {
              if (!disabled)
                await handlers.onToggleCalendar();
            })
          }, [
            ui.icon(ICON.calendar, {
              key: keyPrefix + "-due-icon",
              size: 15,
              color: "text-weak"
            }),
            ui.text(values.dueDate ? formatDate(values.dueDate) : t("dueNotSet"), {
              key: keyPrefix + "-due-text",
              size: 12,
              color: "text-strong",
              weight: "medium",
              tabular: true
            })
          ])
        ])
      ]),
      calendarOpen ? renderCalendar(view, keyPrefix + "-cal", calendarMonth, values.dueDate, disabled, handlers.onDue, handlers.onCalendarMonth) : null
    ]);
  }
  function renderProjectCard(view, project) {
    const key = "project-card-" + project.id;
    const initial = (project.name.trim().charAt(0) || "?").toUpperCase();
    const counts = project.counts;
    const chips = [];
    if (counts) {
      if (counts.in_progress > 0) {
        chips.push(chip(key + "-c-progress", statusLabel("in_progress") + " · " + String(counts.in_progress), "accent"));
      }
      if (counts.review > 0) {
        chips.push(chip(key + "-c-review", statusLabel("review") + " · " + String(counts.review), "status-info"));
      }
      if (counts.rework > 0) {
        chips.push(chip(key + "-c-rework", statusLabel("rework") + " · " + String(counts.rework), "status-warning"));
      }
      if (counts.backlog > 0) {
        chips.push(chip(key + "-c-backlog", statusLabel("backlog") + " · " + String(counts.backlog), "text-weak"));
      }
      if (counts.done > 0) {
        chips.push(chip(key + "-c-done", statusLabel("done") + " · " + String(counts.done), "status-success"));
      }
    }
    return ui.col({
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
      onPress: view.Handler(() => openProject(project))
    }, [
      ui.row({ key: key + "-row", w: "full", gap: 10, align: "center" }, [
        ui.row({ key: key + "-avatar", w: 34, h: 34, center: true, radius: 10, fill: "surface-3", shrink: true }, [ui.text(initial, { key: key + "-avatar-t", size: 14, weight: "semibold", color: "text-strong" })]),
        ui.col({ key: key + "-info", gap: 2, grow: 1, minW: 0 }, [
          ui.text(project.name, {
            key: key + "-name",
            size: 14,
            weight: "semibold",
            color: "text-strong",
            truncate: true
          }),
          project.directory ? ui.text(project.directory, {
            key: key + "-dir",
            size: 11,
            color: "text-weak",
            truncate: true
          }) : null
        ])
      ]),
      chips.length > 0 ? ui.row({ key: key + "-chips", w: "full", gap: 6, align: "center", wrap: true }, chips) : ui.text(t("noTasks"), { key: key + "-empty", size: 11, color: "text-weaker" })
    ]);
  }
  function renderProjects(view) {
    if (projectsLoading && projects.length === 0) {
      return loadingBlock("projects-loading", t("loadingProjects"));
    }
    if (projectsError && projects.length === 0) {
      return errorBanner(view, "projects-error", projectsError, () => loadProjects(false));
    }
    if (projects.length === 0) {
      return emptyBlock("projects-empty", t("noProjects"), t("noProjectsHint"));
    }
    return ui.col({ key: "projects-root", w: "full", gap: 10 }, [
      projectsError ? errorBanner(view, "projects-stale-error", projectsError, () => loadProjects(false)) : null,
      ui.text(t("chooseProject"), { key: "projects-hint", size: 12, color: "text-weak", wrap: true }),
      ...projects.map((project) => renderProjectCard(view, project))
    ]);
  }
  function renderTopBar(view) {
    if (screen === "projects") {
      return ui.row({
        key: "topbar-projects",
        w: "full",
        px: 16,
        py: 10,
        gap: 8,
        align: "center",
        justify: "between",
        wrap: true
      }, [
        ui.row({ key: "topbar-projects-left", gap: 8, align: "center" }, [
          ui.text(t("projectsTitle"), { key: "topbar-projects-title", size: 13, weight: "semibold", color: "text-strong" }),
          projects.length > 0 ? ui.text(t("projectsCount", { count: projects.length }), {
            key: "topbar-projects-count",
            size: 12,
            color: "text-weak"
          }) : null
        ]),
        ui.button({
          key: "topbar-projects-refresh",
          text: t("refresh"),
          variant: "outline",
          size: "small",
          disabled: projectsLoading,
          onPress: view.Handler(() => loadProjects(false))
        })
      ]);
    }
    const project = selectedProject;
    return ui.frame({
      key: "topbar-scene",
      direction: "row",
      w: "full",
      px: 16,
      py: 10,
      gap: 10,
      align: "center",
      wrap: true
    }, [
      ui.button({
        key: "topbar-back",
        text: screen === "board" ? t("backToProjects") : t("backToBoard"),
        variant: "outline",
        size: "small",
        onPress: view.Handler(() => {
          if (screen === "board")
            backToProjects();
          else if (screen === "task" || screen === "create")
            backToBoard();
        })
      }),
      ui.col({ key: "topbar-project", gap: 2, grow: 1, minW: 140 }, [
        ui.text(project ? project.name : t("dialogTitle"), {
          key: "topbar-project-name",
          size: 14,
          weight: "semibold",
          color: "text-strong",
          truncate: true
        }),
        project && project.directory ? ui.text(project.directory, {
          key: "topbar-project-dir",
          size: 11,
          color: "text-weak",
          truncate: true
        }) : null
      ]),
      screen === "board" ? ui.button({
        key: "topbar-new-task",
        text: t("newTask"),
        variant: "primary",
        size: "small",
        disabled: busy || !project,
        onPress: view.Handler(() => openCreate())
      }) : null
    ]);
  }
  function renderTaskCard(view, task2) {
    const key = "task-card-" + task2.id;
    const heading = taskHeadingText(task2);
    const preview = task2.title.trim() && task2.description.trim() ? descriptionPreview(task2.description) : "";
    const total = task2.subtasks.length;
    const done = task2.subtasks.filter((subtask) => subtask.status === "done").length;
    const overdue = !!task2.dueDate && task2.dueDate < todayStr() && task2.status !== "done";
    const chips = [
      chip(key + "-prio", priorityLabel(task2.priority), priorityColor(task2.priority))
    ];
    if (task2.dueDate) {
      const label = overdue ? t("overdue") + " · " + formatDate(task2.dueDate) : t("dueShort", { date: formatDate(task2.dueDate) });
      chips.push(chip(key + "-due", label, overdue ? "status-danger" : "text-weak", overdue ? "status-danger-bg" : "surface-1"));
    }
    if (total > 0) {
      chips.push(chip(key + "-sub", t("subtasksProgress", { done, total }), task2.status === "rework" && done < total ? "status-warning" : "text-weak"));
    }
    return ui.col({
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
      label: task2.id + " " + heading,
      onPress: view.Handler(() => openTask(task2.id))
    }, [
      ui.row({ key: key + "-head", w: "full", gap: 5, align: "start" }, [
        ui.text(task2.id, { key: key + "-id", size: 11, color: "text-weaker", mono: true }),
        ui.text(heading, {
          key: key + "-title",
          size: 13,
          weight: "medium",
          color: "text-strong",
          wrap: true,
          grow: 1,
          minW: 0
        })
      ]),
      preview ? ui.text(preview, {
        key: key + "-desc",
        size: 11,
        color: "text-weak",
        wrap: true,
        maxLines: 2,
        truncate: true
      }) : null,
      ui.row({ key: key + "-chips", w: "full", gap: 6, align: "center", wrap: true }, chips)
    ]);
  }
  function renderBoard(view) {
    if (!selectedProject)
      return renderProjects(view);
    if (boardError && !board) {
      return errorBanner(view, "board-error", boardError, () => loadBoard(selectedProject, false));
    }
    if (boardLoading && !board)
      return loadingBlock("board-loading", t("loadingBoard"));
    const currentBoard = board;
    if (!currentBoard)
      return loadingBlock("board-loading", t("loadingBoard"));
    const query = searchText;
    const matches = (task2) => {
      if (!query)
        return true;
      if (task2.id.toLowerCase().includes(query))
        return true;
      if (task2.title.toLowerCase().includes(query))
        return true;
      if (task2.description.toLowerCase().includes(query))
        return true;
      return task2.subtasks.some((subtask) => subtask.title.toLowerCase().includes(query));
    };
    const filtered = currentBoard.tasks.filter(matches);
    const children = [];
    children.push(ui.row({ key: "board-search-row", w: "full", gap: 8, align: "center", wrap: true }, [
      ui.field({
        key: "board-search-field",
        editor: searchEditor,
        placeholder: t("searchPlaceholder"),
        size: "normal",
        grow: 1,
        minW: 200,
        clearable: true
      })
    ]));
    if (taskError)
      children.push(errorBanner(view, "board-task-error", taskError));
    if (boardError)
      children.push(errorBanner(view, "board-stale-error", boardError, () => loadBoard(selectedProject, true)));
    if (currentBoard.tasks.length === 0) {
      children.push(emptyBlock("board-empty", t("noTasks"), t("noTasksHint"), ui.button({
        key: "board-empty-create",
        text: t("newTask"),
        variant: "primary",
        size: "small",
        disabled: busy,
        onPress: view.Handler(() => openCreate())
      })));
    } else if (query && filtered.length === 0) {
      children.push(emptyBlock("board-no-results", t("noSearchResults"), ""));
    } else {
      for (const status of STATUS_GROUPS) {
        const groupTasks = filtered.filter((task2) => task2.status === status).sort(compareTasks);
        if (groupTasks.length === 0)
          continue;
        const key = "group-" + status;
        const isDone = status === "done";
        const header = ui.row({
          key: key + "-head",
          w: "full",
          gap: 8,
          align: "center",
          pad: 6,
          radius: 8,
          ...isDone ? {
            cursor: "pointer",
            hover: "surface-hover",
            press: "surface-press",
            focusable: true,
            role: "button",
            label: statusLabel(status),
            onPress: view.Handler(() => {
              doneOpen = !doneOpen;
              fire();
            })
          } : {}
        }, [
          ui.row({ key: key + "-dot", w: 8, h: 8, radius: 999, fill: statusColor(status) }),
          ui.text(statusLabel(status), {
            key: key + "-label",
            size: 12,
            weight: "semibold",
            color: "text-strong",
            grow: 1
          }),
          ui.text(String(groupTasks.length), {
            key: key + "-count",
            size: 11,
            color: "text-weak",
            tabular: true
          }),
          isDone ? ui.text(doneOpen ? "▾" : "▸", { key: key + "-chevron", size: 12, color: "text-weak" }) : null
        ]);
        children.push(ui.col({ key, w: "full", gap: 6 }, [header]));
        if (!isDone || doneOpen) {
          const cards = groupTasks.map((task2) => renderTaskCard(view, task2));
          children.push(ui.col({ key: key + "-cards", w: "full", gap: 6, pl: 4 }, cards));
        }
      }
    }
    return ui.col({ key: "board-root", w: "full", gap: 10 }, children);
  }
  function renderCreate(view) {
    return ui.col({ key: "create-root", w: "full", gap: 12 }, [
      taskError ? errorBanner(view, "create-error", taskError) : null,
      ui.col({
        key: "create-form",
        w: "full",
        gap: 14,
        fill: "surface-2",
        border: "border-weak",
        borderWidth: 1,
        radius: 12,
        pad: 14
      }, [
        ui.col({ key: "create-title-col", gap: 4, w: "full" }, [
          fieldLabel("create-title-label", t("fieldTitleOptional")),
          ui.field({
            key: "create-title-field",
            editor: newTitleEditor,
            placeholder: t("titlePlaceholder"),
            size: "normal",
            w: "full"
          })
        ]),
        ui.col({ key: "create-desc-col", gap: 4, w: "full" }, [
          fieldLabel("create-desc-label", t("fieldDescriptionRequired")),
          ui.field({
            key: "create-desc-field",
            editor: newDescEditor,
            placeholder: t("descPlaceholder"),
            multiline: true,
            minH: 110,
            w: "full"
          })
        ]),
        renderTaskControls(view, "create-meta", { status: createStatus, priority: createPriority, dueDate: createDueDate }, busy, createCalendarOpen, createCalMonth, {
          onStatus: (value) => {
            createStatus = value;
            fire();
          },
          onPriority: (value) => {
            createPriority = value;
            fire();
          },
          onDue: (value) => {
            createDueDate = value;
            createCalendarOpen = false;
            if (value)
              createCalMonth = monthKeyFromDate(value);
            fire();
          },
          onToggleCalendar: () => {
            createCalendarOpen = !createCalendarOpen;
            if (createCalendarOpen)
              createCalMonth = monthKeyFromDate(createDueDate || todayStr());
            fire();
          },
          onCalendarMonth: (monthKey) => {
            createCalMonth = monthKey;
            fire();
          }
        }),
        ui.row({ key: "create-actions", w: "full", gap: 8, align: "center", wrap: true }, [
          ui.button({
            key: "create-submit",
            text: t("create"),
            variant: "primary",
            size: "normal",
            disabled: busy,
            loading: busy,
            onPress: view.Handler(async () => {
              await createTaskFromDraft();
            })
          }),
          ui.button({
            key: "create-cancel",
            text: t("cancel"),
            variant: "outline",
            size: "normal",
            disabled: busy,
            onPress: view.Handler(() => backToBoard())
          })
        ])
      ])
    ]);
  }
  function activityText(entry) {
    switch (entry.kind) {
      case "created":
        return t("activity.created");
      case "updated":
        return t("activity.updated", { note: noteLabel(entry.note) });
      case "status": {
        const note = entry.note ? " (" + noteLabel(entry.note) + ")" : "";
        return t("activity.status", {
          from: statusLabel(entry.from),
          to: statusLabel(entry.to),
          note
        });
      }
      case "priority":
        return t("activity.priority", {
          from: priorityLabel(entry.from),
          to: priorityLabel(entry.to)
        });
      case "due":
        return t("activity.due", {
          from: entry.from ? formatDate(entry.from) : t("noDueShort"),
          to: entry.to ? formatDate(entry.to) : t("noDueShort")
        });
      case "subtask_added":
        return t("activity.subtaskAdded", { subtask: entry.note ?? "" });
      case "subtask_status":
        return t("activity.subtaskStatus", {
          subtask: entry.note ?? "",
          from: subtaskStatusLabel(entry.from),
          to: subtaskStatusLabel(entry.to)
        });
      case "subtask_removed":
        return t("activity.subtaskRemoved", { subtask: entry.note ?? "" });
      case "review_requested": {
        const match = (entry.note ?? "").match(/\d+/);
        return t("activity.reviewRequested", { count: match ? match[0] : entry.note ?? "" });
      }
      default:
        return entry.note ?? String(entry.kind);
    }
  }
  function renderSubtaskRow(view, task2, subtask) {
    const key = "subtask-" + subtask.id;
    return ui.row({
      key,
      w: "full",
      gap: 10,
      align: "start",
      fill: "surface-1",
      border: "border-weak",
      borderWidth: 1,
      radius: 8,
      pad: 8
    }, [
      ui.col({ key: key + "-info", gap: 4, grow: 1, minW: 0 }, [
        ui.row({ key: key + "-top", gap: 6, align: "center", wrap: true }, [
          ui.text(subtask.id, {
            key: key + "-id",
            size: 11,
            color: "text-weaker",
            mono: true
          }),
          ui.text(kindLabel(subtask.kind), {
            key: key + "-kind",
            size: 11,
            color: kindColor(subtask.kind),
            weight: "semibold"
          })
        ]),
        ui.text(subtask.title, {
          key: key + "-title",
          size: 12,
          color: subtask.status === "done" ? "text-weak" : "text-base",
          wrap: true,
          selectable: true
        })
      ]),
      ui.col({ key: key + "-buttons", gap: 4, shrink: true }, [
        ui.row({ key: key + "-buttons-r1", gap: 4 }, [
          iconButton(view, key + "-status-backlog", {
            icon: STATUS_ICONS.backlog.icon,
            label: subtaskStatusLabel("backlog"),
            color: STATUS_ICONS.backlog.color,
            selected: subtask.status === "backlog",
            disabled: busy,
            size: 28,
            iconSize: 15,
            onPress: async () => {
              if (subtask.status !== "backlog")
                await changeSubtaskStatus(subtask.id, "backlog");
            }
          }),
          iconButton(view, key + "-status-in_progress", {
            icon: STATUS_ICONS.in_progress.icon,
            label: subtaskStatusLabel("in_progress"),
            color: STATUS_ICONS.in_progress.color,
            selected: subtask.status === "in_progress",
            disabled: busy,
            size: 28,
            iconSize: 15,
            onPress: async () => {
              if (subtask.status !== "in_progress")
                await changeSubtaskStatus(subtask.id, "in_progress");
            }
          })
        ]),
        ui.row({ key: key + "-buttons-r2", gap: 4 }, [
          iconButton(view, key + "-status-done", {
            icon: STATUS_ICONS.done.icon,
            label: subtaskStatusLabel("done"),
            color: STATUS_ICONS.done.color,
            selected: subtask.status === "done",
            disabled: busy,
            size: 28,
            iconSize: 15,
            onPress: async () => {
              if (subtask.status !== "done")
                await changeSubtaskStatus(subtask.id, "done");
            }
          }),
          iconButton(view, key + "-delete", {
            icon: ICON.trash,
            label: t("delete"),
            color: "text-weak",
            disabled: busy,
            size: 28,
            iconSize: 15,
            onPress: async () => {
              await deleteSubtaskAction(subtask.id);
            }
          })
        ])
      ])
    ]);
  }
  function renderDescriptionLines(key, text) {
    const lines = text.split(/\r?\n/);
    return ui.col({ key, gap: 4, w: "full" }, lines.map((line, index) => line.trim() === "" ? ui.row({ key: key + "-gap-" + String(index), w: "full", h: 6 }) : ui.text(line, {
      key: key + "-line-" + String(index),
      size: 13,
      color: "text-base",
      wrap: true,
      selectable: true
    })));
  }
  function renderTask(view) {
    const task2 = selectedTask();
    if (!task2) {
      return ui.col({ key: "task-missing", w: "full", gap: 10 }, [
        ui.text(t("noTasks"), { key: "task-missing-text", size: 13, color: "text-weak" }),
        ui.button({
          key: "task-missing-back",
          text: t("backToBoard"),
          variant: "outline",
          size: "small",
          onPress: view.Handler(() => backToBoard())
        })
      ]);
    }
    const key = "task-detail-" + task2.id;
    const total = task2.subtasks.length;
    const done = task2.subtasks.filter((subtask) => subtask.status === "done").length;
    const overdue = !!task2.dueDate && task2.dueDate < todayStr() && task2.status !== "done";
    const children = [];
    children.push(taskError ? errorBanner(view, key + "-error", taskError) : null);
    const headerChips = ui.row({ key: key + "-chips", gap: 8, align: "center", wrap: true }, [
      ui.text(task2.id, { key: key + "-id", size: 12, color: "text-weaker", mono: true }),
      chip(key + "-prio-head", priorityLabel(task2.priority), priorityColor(task2.priority)),
      task2.dueDate ? chip(key + "-due-head", overdue ? t("overdue") + " · " + formatDate(task2.dueDate) : t("dueShort", { date: formatDate(task2.dueDate) }), overdue ? "status-danger" : "text-weak", overdue ? "status-danger-bg" : "surface-1") : null,
      total > 0 ? chip(key + "-sub-head", t("subtasksProgress", { done, total }), "text-weak") : null
    ]);
    const headerActions = !editingTask ? ui.row({ key: key + "-head-actions", gap: 6, align: "center" }, [
      iconButton(view, key + "-edit", {
        icon: ICON.edit,
        label: t("editTask"),
        color: "text-base",
        disabled: busy,
        onPress: () => startEditTask()
      }),
      iconButton(view, key + "-delete", {
        icon: ICON.trash,
        label: t("delete"),
        color: "text-weak",
        disabled: busy,
        onPress: async () => {
          await deleteCurrentTask();
        }
      })
    ]) : null;
    children.push(ui.row({ key: key + "-head", w: "full", gap: 8, align: "center", justify: "between", wrap: true }, [headerChips, headerActions]));
    if (!editingTask) {
      const main = [];
      if (task2.title.trim()) {
        main.push(ui.text(task2.title, {
          key: key + "-ro-title",
          size: 18,
          weight: "semibold",
          color: "text-strong",
          wrap: true,
          selectable: true
        }));
      }
      main.push(renderDescriptionLines(key + "-ro-desc", task2.description));
      children.push(ui.col({
        key: key + "-main",
        w: "full",
        gap: 10,
        fill: "surface-2",
        border: "border-weak",
        borderWidth: 1,
        radius: 12,
        pad: 14
      }, main));
    } else {
      children.push(ui.col({
        key: key + "-main",
        w: "full",
        gap: 14,
        fill: "surface-2",
        border: "border-weak",
        borderWidth: 1,
        radius: 12,
        pad: 14
      }, [
        ui.col({ key: key + "-title-col", gap: 4, w: "full" }, [
          fieldLabel(key + "-title-label", t("fieldTitleOptional")),
          ui.field({
            key: key + "-title-field",
            editor: taskTitleEditor,
            placeholder: t("titlePlaceholder"),
            size: "normal",
            w: "full"
          })
        ]),
        ui.col({ key: key + "-desc-col", gap: 4, w: "full" }, [
          fieldLabel(key + "-desc-label", t("fieldDescriptionRequired")),
          ui.field({
            key: key + "-desc-field",
            editor: taskDescEditor,
            placeholder: t("descPlaceholder"),
            multiline: true,
            minH: 110,
            w: "full"
          })
        ]),
        renderTaskControls(view, key + "-edit-meta", { status: editStatus, priority: editPriority, dueDate: editDueDate }, busy, taskCalendarOpen, taskCalMonth, {
          onStatus: (value) => {
            editStatus = value;
            fire();
          },
          onPriority: (value) => {
            editPriority = value;
            fire();
          },
          onDue: (value) => {
            editDueDate = value;
            taskCalendarOpen = false;
            if (value)
              taskCalMonth = monthKeyFromDate(value);
            fire();
          },
          onToggleCalendar: () => {
            taskCalendarOpen = !taskCalendarOpen;
            if (taskCalendarOpen)
              taskCalMonth = monthKeyFromDate(editDueDate || todayStr());
            fire();
          },
          onCalendarMonth: (monthKey) => {
            taskCalMonth = monthKey;
            fire();
          }
        }),
        ui.row({ key: key + "-edit-actions", w: "full", gap: 8, align: "center", wrap: true }, [
          ui.button({
            key: key + "-save",
            text: t("saveChanges"),
            variant: "primary",
            size: "small",
            disabled: busy,
            loading: busy,
            onPress: view.Handler(async () => {
              await saveTaskDetails();
            })
          }),
          ui.button({
            key: key + "-cancel",
            text: t("cancel"),
            variant: "outline",
            size: "small",
            disabled: busy,
            onPress: view.Handler(() => cancelEditTask())
          })
        ])
      ]));
    }
    if (!editingTask) {
      if (task2.status === "review") {
        const reviewChildren = [
          ui.row({ key: key + "-review-row", w: "full", gap: 8, align: "center", wrap: true }, [
            ui.text(t("reviewWaiting"), {
              key: key + "-review-text",
              size: 12,
              color: "text-base",
              wrap: true,
              grow: 1,
              minW: 200
            }),
            ui.button({
              key: key + "-review-approve",
              text: t("approveDone"),
              variant: "primary",
              size: "small",
              disabled: busy,
              onPress: view.Handler(async () => {
                await approveCurrent();
              })
            }),
            ui.button({
              key: key + "-review-changes",
              text: t("requestChanges"),
              variant: "outline",
              size: "small",
              disabled: busy,
              onPress: view.Handler(() => openFixesComposer())
            })
          ])
        ];
        if (showFixes) {
          reviewChildren.push(ui.col({ key: key + "-fixes-form", w: "full", gap: 6 }, [
            ui.text(t("requestChangesHelp"), {
              key: key + "-fixes-help",
              size: 11,
              color: "text-weak",
              wrap: true
            }),
            ui.field({
              key: key + "-fixes-field",
              editor: fixesEditor,
              placeholder: t("fixesPlaceholder"),
              multiline: true,
              minH: 74,
              w: "full"
            }),
            ui.row({ key: key + "-fixes-actions", w: "full", gap: 8, align: "center", wrap: true }, [
              ui.button({
                key: key + "-fixes-send",
                text: t("sendFixes"),
                variant: "primary",
                size: "small",
                disabled: busy,
                onPress: view.Handler(async () => {
                  await sendFixes();
                })
              }),
              ui.button({
                key: key + "-fixes-cancel",
                text: t("cancel"),
                variant: "outline",
                size: "small",
                disabled: busy,
                onPress: view.Handler(() => {
                  showFixes = false;
                  fire();
                })
              })
            ])
          ]));
        }
        children.push(ui.col({
          key: key + "-review",
          w: "full",
          gap: 10,
          fill: "surface-2",
          border: "border-weak",
          borderWidth: 1,
          radius: 12,
          pad: 14
        }, reviewChildren));
      } else if (task2.status === "rework") {
        children.push(ui.row({
          key: key + "-rework-hint",
          w: "full",
          fill: "status-warning-bg",
          border: "border-weak",
          radius: 10,
          pad: 10
        }, [
          ui.text(t("reworkHint"), {
            key: key + "-rework-hint-text",
            size: 12,
            color: "text-base",
            wrap: true
          })
        ]));
      }
    }
    const subtaskRows = task2.subtasks.map((subtask) => renderSubtaskRow(view, task2, subtask));
    children.push(ui.col({
      key: key + "-subtasks",
      w: "full",
      gap: 10,
      fill: "surface-2",
      border: "border-weak",
      borderWidth: 1,
      radius: 12,
      pad: 14
    }, [
      ui.row({ key: key + "-subtasks-head", w: "full", gap: 8, align: "center", wrap: true }, [
        ui.text(t("subtasksTitle"), {
          key: key + "-subtasks-title",
          size: 13,
          weight: "semibold",
          color: "text-strong",
          grow: 1
        }),
        total > 0 ? ui.text(String(done) + "/" + String(total), {
          key: key + "-subtasks-count",
          size: 11,
          color: "text-weak",
          tabular: true
        }) : null
      ]),
      ui.row({ key: key + "-subtasks-add", w: "full", gap: 6, align: "center", wrap: true }, [
        ui.field({
          key: key + "-subtasks-field",
          editor: newSubtaskEditor,
          placeholder: t("addSubtaskPlaceholder"),
          size: "normal",
          grow: 1,
          minW: 200,
          onSubmit: view.Handler(async () => {
            await addSubtaskFromEditor();
          })
        }),
        ui.button({
          key: key + "-subtasks-add-btn",
          text: t("add"),
          variant: "outline",
          size: "small",
          disabled: busy,
          onPress: view.Handler(async () => {
            await addSubtaskFromEditor();
          })
        })
      ]),
      ui.col({ key: key + "-subtasks-kind-col", gap: 6, w: "full" }, [
        fieldLabel(key + "-subtasks-kind-label", t("fieldKind")),
        ui.row({ key: key + "-subtasks-kind", gap: 6, align: "center", wrap: true }, [
          textChoiceButton(view, key + "-subtasks-kind-task", {
            label: kindLabel("task"),
            color: kindColor("task"),
            selected: newSubtaskKind === "task",
            disabled: busy,
            onPress: () => {
              newSubtaskKind = "task";
              fire();
            }
          }),
          textChoiceButton(view, key + "-subtasks-kind-fix", {
            label: kindLabel("fix"),
            color: kindColor("fix"),
            selected: newSubtaskKind === "fix",
            disabled: busy,
            onPress: () => {
              newSubtaskKind = "fix";
              fire();
            }
          })
        ])
      ]),
      ...subtaskRows,
      subtaskRows.length === 0 ? ui.text(t("noSubtasks"), { key: key + "-subtasks-empty", size: 12, color: "text-weak" }) : null
    ]));
    const recentActivity = task2.activity.slice(-10).reverse();
    if (recentActivity.length > 0) {
      const activityRows = recentActivity.map((entry, index) => ui.row({ key: key + "-act-" + String(index), w: "full", gap: 8, align: "start" }, [
        ui.text(formatActivityTime(entry.at), {
          key: key + "-act-" + String(index) + "-time",
          size: 11,
          color: "text-weaker",
          mono: true,
          minW: 78
        }),
        ui.text(t("actor." + entry.actor), {
          key: key + "-act-" + String(index) + "-actor",
          size: 11,
          color: "text-weak",
          minW: 52
        }),
        ui.text(activityText(entry), {
          key: key + "-act-" + String(index) + "-text",
          size: 12,
          color: "text-base",
          wrap: true,
          grow: 1
        })
      ]));
      children.push(ui.col({
        key: key + "-activity",
        w: "full",
        gap: 8,
        fill: "surface-2",
        border: "border-weak",
        borderWidth: 1,
        radius: 12,
        pad: 14
      }, [
        ui.text(t("activityTitle"), {
          key: key + "-activity-title",
          size: 13,
          weight: "semibold",
          color: "text-strong"
        }),
        ...activityRows
      ]));
    }
    return ui.col({ key: "task-root", w: "full", gap: 12 }, children);
  }
  function renderScreen(view) {
    if (screen === "projects")
      return renderProjects(view);
    if (screen === "board")
      return renderBoard(view);
    if (screen === "create")
      return renderCreate(view);
    return renderTask(view);
  }
  function headerDescription() {
    if (screen === "projects" || !selectedProject)
      return t("dialogDescription");
    return selectedProject.directory ? selectedProject.name + " · " + selectedProject.directory : selectedProject.name;
  }
  function renderDialog(view) {
    return ui.frame({
      key: "todo-dialog-root",
      direction: "col",
      w: "full",
      h: "full",
      gap: 0,
      focusReturn: "todo-sidebar-btn"
    }, [
      ui.dialogHeader({
        key: "todo-dialog-header",
        title: t("dialogTitle"),
        description: headerDescription(),
        closeLabel: t("close")
      }),
      renderTopBar(view),
      ui.divider({ key: "todo-dialog-divider" }),
      ui.col({
        key: "todo-dialog-body",
        grow: 1,
        minH: 0,
        shrink: true,
        scrollY: true,
        px: 16,
        pt: 14,
        pb: 16,
        gap: 14,
        w: "full"
      }, [renderScreen(view)])
    ]);
  }
  ctx.AddDialog({
    id: DIALOG_ID,
    title: t("dialogTitle"),
    size: "x-large",
    render: (view) => view.Memo("todo-dialog-root", dialogVersion(), () => renderDialog(view))
  });
  ctx.AddCommand({
    id: "tasks",
    title: t("commandTitle"),
    description: t("commandDescription"),
    keywords: "tasks todo туду задачі backlog board дошка",
    group: t("commandGroup"),
    slash: { name: "tasks", arguments: true },
    run: () => openTodo()
  });
  sidebarContribution = ctx.AddSlot({
    id: "todo-sidebar",
    at: "sidebar.section",
    order: 2,
    render: (view) => ui.row({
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
      onPress: view.Handler(() => openTodo())
    }, [
      ui.icon("bullet-list", {
        key: "todo-sidebar-icon",
        size: 16,
        color: "#74777b",
        hoverGroupColor: "text-strong"
      }),
      ui.text(t("sidebarLabel"), {
        key: "todo-sidebar-label",
        size: 13,
        color: "#74777b",
        hoverGroupColor: "text-strong",
        grow: 1,
        minW: 0
      }),
      badgeCount > 0 ? ui.row({
        key: "todo-sidebar-badge",
        px: 7,
        py: 2,
        radius: 999,
        fill: "accent-subtle",
        align: "center",
        justify: "center",
        shrink: true
      }, [
        ui.text(badgeCount > 99 ? "99+" : String(badgeCount), {
          key: "todo-sidebar-badge-text",
          size: 11,
          weight: "semibold",
          color: "text-interactive",
          tabular: true
        })
      ]) : null
    ])
  });
  try {
    Sessions.RoutedChanged.Connect(() => {
      scheduleBadgeRefresh();
    });
  } catch {}
  try {
    Server.Connected.Connect((connected) => {
      if (connected)
        scheduleBadgeRefresh();
    });
  } catch {}
  scheduleBadgeRefresh();
  const remoteEvents = Server.OnEvent("rpc.opencode-todo-flow.", { server: "*" });
  remoteEvents.Connect(() => {
    scheduleBadgeRefresh();
    if (!Dialog.IsOpen(DIALOG_ID))
      return;
    if (refreshTimer) {
      try {
        refreshTimer.cancel();
      } catch {}
      refreshTimer = null;
    }
    refreshTimer = task.delay(0.25, () => {
      refreshTimer = null;
      if (!Dialog.IsOpen(DIALOG_ID))
        return;
      if (screen === "projects")
        loadProjects(true);
      else if ((screen === "board" || screen === "task") && selectedProject)
        loadBoard(selectedProject, true);
    });
  });
});
export {
  init_default as default
};
