# Taskline — sidebar tasks & todo board for OpenCode

[![npm version](https://img.shields.io/npm/v/opencode-taskline.svg)](https://www.npmjs.com/package/opencode-taskline)

A **sidebar tasks & todo board** for **OpenCode Desktop** with a built-in agent workflow: priorities, due dates, subtasks, review/rework fixes and explicit user approval.

- **Plugin name:** Taskline
- **Package:** `opencode-taskline`
- **UI language:** English only
- **Compatible with:** OpenCode 2 / Desktop plugin contract `1.22` (tested on OpenCode Desktop 2.7.0)

## Screenshots

![Taskline task board in OpenCode Desktop](docs/screenshots/board.png)

| Task detail | New task |
| --- | --- |
| ![Task detail with subtasks and review actions](docs/screenshots/task-detail.png) | ![New task form](docs/screenshots/new-task.png) |

## Features

- **Taskline item in the sidebar** with a **live badge** showing the number of backlog tasks (not taken into work yet). For an open session it counts the current project's backlog; on Home it sums the backlog across all projects. Updates in real time when you or the agent add, move or delete tasks. Click the item or run **`/tasks`** to open the modal.
- **Projects are first-class**: every task belongs to an OpenCode project.
  - With an open session, the modal opens that session's project board immediately.
  - On Home (no session), or via **← Projects**, you get a project picker with task counters.
- **Local numeric IDs**: task IDs are `1`, `2`, … inside each project (every project starts at 1); subtask IDs are `1.1`, `1.2`, … Older `T-1` IDs are migrated automatically and still accepted as tool input.
- **Task fields**:
  - **Description is required, title is optional** — the minimum to create a task is just the description. When the title is empty, the first line of the description is used as the heading.
  - **Status** (text buttons): `Backlog`, `In progress`, `In review`, `Needs rework`, `Done`. During creation only `Backlog` (default) and `In progress` are offered; `In review`, `Needs rework` and `Done` are set later in the task editor or by the agent.
  - **Priority** (text buttons): `Urgent`, `High`, `Medium`, `Low`.
  - **Due date**: chosen only via the **date + calendar icon button** and an inline button calendar with month navigation. New tasks default to **today**; today's cell is highlighted in the calendar. Overdue tasks are marked in the list.
  - Subtasks and review **fixes** (separate kinds, each with statuses `To do` / `In progress` / `Done`).
- **Calm, readable UI with a few accents**: status and priority choices are text buttons; only obvious actions use icons (edit pencil, red delete trash, calendar, calendar arrows, plus on Create/Add). Accent colors: **Urgent** is orange, **High** is red, today's due date is orange, **In progress** cards have a blue outline, project **In progress** badges are blue, and board status dots are gray (Backlog) / blue (In progress) / yellow (In review) / red (Needs rework) / green (Done). Everything else stays neutral.
- **Read-only task view**: opening a task shows the title on top and the description below (no fields or labels). Editing starts only after pressing the **edit** icon button; **Create / Save / Cancel** are plain light/outline text buttons. The **Subtasks & fixes** and **Activity** sections are collapsible accordions with the arrow next to the label: collapsed sections are just a plain text row (no card background/border), expanded ones are cards. **Subtasks & fixes** opens expanded when the task has at least one subtask (collapsed when empty); **Activity** always starts collapsed.
- **Subtask cards**: a two-block row — left: ID + kind text on top and task text below; right: two buttons — a **status toggle** that cycles `To do → In progress → Done → To do` on click (gray → blue → green) and a red trash icon for delete.
- **Board ordering**: priority first (`Urgent > High > Medium > Low`), then due date (earliest first, no due last), then manual order. The same ordering is used in the list, for the agent and for `todo_next`.

## Review / rework workflow

1. The agent starts a task: `todo_start` → **In progress**.
2. Work is done: `todo_submit` → **In review**.
3. You review:
   - Approve → **Done** (user-confirmed; manually from the modal or the agent with `todo_approve` + `confirmedByUser: true`).
   - Reject / list corrections → **Needs rework**, each line becomes a separate **fix** subtask.
4. The agent works fixes one by one: `todo_start_subtask` → work → `todo_complete_subtask`. When the last fix is done, the parent task **automatically returns to In review**.
5. Adding an open fix to a task in Review/Done reopens it as **Needs rework**; adding an ordinary subtask reopens it as **In progress**.
6. The agent can never set a task to **Done** on its own: `todo_approve` requires `confirmedByUser: true`, and `todo_update` refuses status `done`. You can always change any status manually in the modal.

## Agent integration

The server part registers 12 tools in the `todo` namespace (shown in OpenCode as `todo_list`, `todo_next`, etc.):

| Tool | Purpose |
| --- | --- |
| `todo_list` | List project tasks in priority/due order (optionally include done). |
| `todo_next` | Pick the next task: continue an `in_progress` task, otherwise the highest-priority / earliest-due backlog or rework task; for rework with open fixes, returns the next fix. |
| `todo_get` | Show one task with description, subtasks/fixes and recent activity. |
| `todo_create` | Create a task in the current project from chat. `description` is required; `title` is optional; `status` is `backlog` (default) or `in_progress`; due date defaults to today when omitted. |
| `todo_update` | Edit title/description/priority/due date or manually override status (empty description and status `done` are refused). |
| `todo_start` | Claim a backlog/rework task and move it to `in_progress`. |
| `todo_submit` | Move an in-progress task with no open subtasks into `review`. |
| `todo_request_changes` | Move a task to `rework` and create one fix subtask per entry in `fixes`. |
| `todo_start_subtask` | Move one subtask/fix to `in_progress`. |
| `todo_complete_subtask` | Mark a subtask/fix done; auto-returns a rework parent to review when all are done. |
| `todo_add_subtask` | Add a subtask or a fix to a task. |
| `todo_approve` | Move a reviewed task to `done`, only with `confirmedByUser: true`. |

Before model calls, the plugin injects a compact system context block with workflow rules and the current project's active tasks (ordered by priority, then due date), so the agent always knows what to do next without any `AGENTS.md` setup.

You don't need to name a task ID in chat: ask "do the next task from the task list" and the agent calls `todo_next`, claims the task with `todo_start`, submits it with `todo_submit`, etc. If you reject it, describe the fixes or use **Request changes** in the modal.

## Install

From npm ([opencode-taskline](https://www.npmjs.com/package/opencode-taskline)):

```sh
opencode plugin add opencode-taskline
```

From a local checkout — add the path to the global `opencode.json` (so Desktop loads the GUI part):

```jsonc
// ~/.config/opencode/opencode.json
{
  "plugins": [
    "/absolute/path/to/opencode-taskline"
  ]
}
```

On first run OpenCode Desktop asks to enable **Taskline** (it needs the `server-rpc` capability). After that **Taskline** appears in the sidebar.

## Usage

- **Sidebar → Taskline** or **`/tasks`** opens the modal.
- **New task**: title (optional), description (required), status as `Backlog` / `In progress`, priority as text buttons, due date via the date + calendar button (defaults to today). Creating a task with only the description works.
- **Open a task**: read-only view with title above and description below. Press the **edit** icon to open the form; save/cancel are plain text buttons.
- **Subtasks & fixes**: add with the input + Add button, pick the kind as text buttons; the same **Kind** buttons filter the displayed list (show only `subtask` or only `fix`). Change status with the toggle button on each subtask card.
- **Review**: **✓ Looks good — Done** or **Request changes** with one fix per line.
- **Rework**: fix subtasks are shown with their statuses; changes made by the agent update the open modal live. Deleting a task or a subtask always asks for confirmation.
- **← Projects**: switch to another project or open a board from Home.

## Data & safety

- State is stored server-side via `ctx.storage` under `board:<projectId>` (the OpenCode project ID). Empty boards are not persisted.
- Every read/mutation reads storage directly, so multiple plugin instances/locations and the GUI/RPC/agent tools always share one consistent board.
- No network calls; everything stays local to your OpenCode server.
- Local numeric IDs are normalized on read; `T-…` legacy values are still accepted by the tools.

## Development

```sh
npm install
npm run check   # server + GUI typecheck, GUI bundle build, bun tests
```

Project layout:

- `src/board.ts` — pure task model, statuses, priorities, sorting, subtasks/fixes, transitions; unit-tested.
- `src/service.ts` — storage-backed shared board service, write queue, RPC change events.
- `src/rpc.ts` — RPC contract (`opencode-taskline`): `projects`, `board`, task/subtask mutations, `changed` event.
- `src/index.ts` — server plugin: tools, context injection hook, RPC handlers.
- `src/format.ts` — agent-facing text formatting.
- `gui/init.ts`, `gui/i18n.ts` — Desktop GUI half (sidebar item with live badge, `/tasks` command, modal); bundled to `gui/init.js` by `npm run build:gui`.
- `gui/icons/` — plugin-owned SVG icons (calendar, edit, trash, calendar arrows).
- `tests/` — task workflow tests and multi-instance storage tests.
- `docs/KNOWN-ISSUES.md` — recorded Desktop/API pitfalls and fixes.

## Known issues / notes

See [`docs/KNOWN-ISSUES.md`](docs/KNOWN-ISSUES.md). In particular:

- OpenCode Desktop issue [#74815](https://github.com/anomalyco/opencode/issues/74815): `view.Memo` around `ui.field` must include `editor.Version()` in the version key, otherwise dialog text fields never focus and cannot be typed into. Our dialog memo key (`dialogVersion()` in `gui/init.ts`) includes every editor version.
- Unknown host icon names render as a generic file glyph; plugin-owned SVGs in `gui/icons/` avoid relying on the host icon catalog.
- The GUI plugin API has no native date/calendar picker; due dates use an inline button calendar with today highlighted.
- The server plugin can load in multiple locations/instances; `TodoService` always reads `ctx.storage` as the source of truth.

## License

MIT
