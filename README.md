# Tasks (opencode-todo-flow)

A Linear-style, project-scoped task board for **OpenCode Desktop** with a real agent workflow: priorities, due dates, subtasks, review, rework fixes and explicit user approval.

The visible name in OpenCode is **Tasks**. Working package name: `opencode-todo-flow`. Made for OpenCode 2 / Desktop plugin contract `1.22` (tested on OpenCode Desktop 2.7.0).

## What it does

- **Tasks item in the sidebar**, right under Memory (in English it is always **Tasks**), with a **live badge** showing how many tasks are still in the backlog (not taken into work yet). For an open session it counts the current project's backlog; on Home it sums the backlog across all projects. The number updates in real time when you or the agent add, move or delete tasks. Click the item or run **`/tasks`** to open the modal.
- **Projects are first-class**: a task belongs to an OpenCode project.
  - When a session is open, the modal opens that session's project board immediately.
  - On Home (no session), or via **← Projects**, you get the project picker with every OpenCode project and task counters.
- **Linear-like tasks**:
  - statuses: `backlog`, `in_progress`, `review`, `rework`, `done` (localized labels in the UI);
  - priorities: `urgent`, `high`, `medium`, `low`;
  - **local numeric ids**: task ids are just `1`, `2`, … inside each project (every project starts from 1); subtasks are `1.1`, `1.2`, … Old `T-1` ids from earlier versions are migrated automatically and are still accepted as tool input;
  - due date is chosen **only through the calendar icon** and an **inline button calendar** with month navigation; creating a task automatically sets the due date to **today**; today's cell is highlighted in the calendar (accent border/fill), overdue tasks are highlighted in the list;
  - **description is required, title is optional** — the minimum to create a task is just the description;
  - subtasks and review **fixes** (separate kinds, each with statuses `backlog` / `in_progress` / `done`);
  - title (optional) and description (required) are stacked in a **column**, then **one row** of label-over groups: status and priority are **icon buttons** (plugin-owned SVGs; statuses are gray/blue/yellow/red/green, only urgent is red among priorities), while the due date is a single **date + calendar icon button**; Create/Save/Cancel are plain light/outline text buttons;
  - subtask cards use a readable two-block row: id + colored text type + task text on the left, and a 2×2 grid of icon buttons on the right (statuses + neutral trash icon); the subtask type selector is colored text too;
  - opening a task shows a **read-only view** (title on top, description below, no field labels); editing starts only after pressing the edit icon button (save/cancel are icon buttons too);
  - activity history, manual status/priority/due/edit/delete (with confirmation).
- **Board ordering**: priority first (`urgent > high > medium > low`), then due date (earliest first, no due last), then manual order. The same ordering is used for the list, for the agent and for `todo_next`.
- **Review / rework flow**:
  - A task on review waits for you. You can approve it into Done or send it back to rework with a list of fixes (one line = one fix subtask).
  - The agent works fixes one by one: `todo_start_subtask` → work → `todo_complete_subtask`. When the last fix is done, the parent task **automatically returns to review**.
  - Adding an open fix to a task in review/done reopens it as rework; adding an ordinary subtask reopens it as in_progress.
  - Done requires explicit user approval. The agent tool `todo_approve` only accepts `confirmedByUser: true`, and `todo_update` refuses to set status `done`. You can always change any status manually in the GUI.

## Agent integration

The server part registers 12 tools in the `todo` namespace (shown in OpenCode as `todo_list`, `todo_next`, etc.):

| Tool | Purpose |
| --- | --- |
| `todo_list` | List project tasks in priority/due order (optionally include done). |
| `todo_next` | Pick the next task: continue an `in_progress` task, otherwise the highest-priority / earliest-due backlog or rework task; for rework with open fixes, returns the next fix. |
| `todo_get` | Show one task with description, subtasks/fixes and recent activity. |
| `todo_create` | Create a task in the current project from chat. `description` is required; `title` and `status` are optional; due date defaults to today when omitted. |
| `todo_update` | Edit title/description/priority/due date or manually override status (empty description and status `done` are refused). |
| `todo_start` | Claim a backlog/rework task and move it to `in_progress`. |
| `todo_submit` | Move an in-progress task with no open subtasks into `review`. |
| `todo_request_changes` | Move a task to `rework` and create one fix subtask per entry in `fixes`. |
| `todo_start_subtask` | Move one subtask/fix to `in_progress`. |
| `todo_complete_subtask` | Mark a subtask/fix done; auto-returns a rework parent to review when all are done. |
| `todo_add_subtask` | Add a subtask or a fix to a task. |
| `todo_approve` | Move a reviewed task to `done`, only with `confirmedByUser: true`. |

Additionally, before model calls the plugin injects a compact system context block with the workflow rules and the current project's active tasks (ordered by priority then due date), so the agent always knows what to do next without any `AGENTS.md` setup.

You don't need to name the task id when talking to the agent: ask "do the next task from the task list" and it calls `todo_next`, claims the task with `todo_start`, submits it to review with `todo_submit`, etc. If you reject it, tell the agent what to fix or use the **Request changes** button in the modal.

## Install

After publishing (npm) or from a local checkout:

```jsonc
// ~/.config/opencode/opencode.json (global, so GUI is loaded in Desktop)
{
  "plugins": [
    "/absolute/path/to/opencode-todo-flow"
  ]
}
```

or, once the package is on npm:

```sh
opencode plugin add opencode-todo-flow
```

The OpenCode Desktop app asks to enable **Tasks** the first time (it needs the `server-rpc` capability). After that the **Tasks** item appears in the sidebar under **Memory**.

## Usage

- **Sidebar → Tasks** or **`/tasks`** opens the modal.
- **New task**: title (optional), description (required), then pick status, priority and due date with colored icon buttons and the calendar icon. Creating a task with only the description works (defaults: backlog, medium priority, due date today). Today's day is highlighted in the calendar.
- Click a task to open its **read-only view**: title on top, description below, no labels. Press the edit icon button to open the edit form (title, description, status/priority/due icon row, calendar), save/cancel with icon buttons. Subtasks & fixes have icon status buttons in a 2×2 grid, activity log and delete (with confirmation) are below.
- **Review**: "✓ Looks good — Done" or "Request changes" with one fix per line.
- **Rework**: fix subtasks are shown with their statuses; changes made by the agent update the open modal live.
- **← Projects**: switch to another project or open a board from Home.
- In chat: ask the agent to do the next task, or add/edit a task in words. The agent sees the board automatically.

## Known issues / notes

See [`docs/KNOWN-ISSUES.md`](docs/KNOWN-ISSUES.md). In particular:

- OpenCode Desktop issue [#74815](https://github.com/anomalyco/opencode/issues/74815): `view.Memo` around `ui.field` must include `editor.Version()` in the version key, otherwise dialog text fields never focus and cannot be typed into. Our dialog memo key (`dialogVersion()` in `gui/init.ts`) includes the versions of every editor.
- The GUI plugin API has no native date/calendar picker widget, so the due date is chosen through an inline button calendar (with today highlighted and auto-selected on creation).
- The server plugin can load in multiple locations/instances; `TodoService` always reads `ctx.storage` as the source of truth.

## Data & safety

- State is stored server-side through `ctx.storage` under `board:<projectId>` (the OpenCode project id). Empty boards are not persisted.
- All reads/mutations always go to storage, so multiple plugin instances/locations and the GUI/RPC/agent tools share one consistent board.
- No network calls; everything is local to your OpenCode server.

## Development

```sh
npm install
npm run check   # server + GUI typecheck, GUI bundle build, bun tests
```

Layout:

- `src/board.ts` — pure task model, statuses, priorities, sorting, subtasks/fixes, transitions; unit-tested.
- `src/service.ts` — storage-backed shared board service, write queue, RPC change events.
- `src/rpc.ts` — RPC contract (`opencode-todo-flow`): `projects`, `board`, task/subtask mutations, `changed` event.
- `src/index.ts` — server plugin: tools, context injection hook, RPC handlers.
- `src/format.ts` — agent-facing text formatting.
- `gui/init.ts`, `gui/i18n.ts` — Desktop GUI half (sidebar item, `/tasks` command, modal); bundled to `gui/init.js` with `npm run build:gui`.
- `tests/` — board workflow tests and multi-instance storage tests.
- `docs/KNOWN-ISSUES.md` — recorded Desktop/API pitfalls, including #74815.

The GUI types come from `@opencode/plugin/gui-experimental/tsconfig.json`; the server part targets OpenCode's `@opencode/plugin` v2 Promise API and `@opencode/plugin/rpc`.

## License

MIT
