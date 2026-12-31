# opencode-todo-flow

A Linear-style, project-scoped todo board for **OpenCode Desktop** with a real agent workflow: priorities, due dates, subtasks, review, rework fixes and explicit user approval.

> Working name: `opencode-todo-flow`. Made for OpenCode 2 / Desktop plugin contract `1.22` (tested on OpenCode Desktop 2.7.0).

## What it does

- **Todo item in the sidebar**, right under Memory. Click it (or run `/todo`) to open the board in a modal.
- **Projects are first-class**: a task belongs to an OpenCode project.
  - When a session is open, the modal opens that session's project board immediately.
  - On Home (no session), or via **← Projects**, you get the project picker with every OpenCode project and task counters.
- **Linear-like tasks**:
  - statuses: `backlog`, `in_progress`, `review`, `rework`, `done` (labels are localized in the UI);
  - priorities: `urgent`, `high`, `medium`, `low`;
  - due date (`YYYY-MM-DD`) with Today / Tomorrow / +7 days / Clear presets and overdue highlighting;
  - subtasks and review **fixes** (separate kinds, each with its own status `backlog` / `in_progress` / `done`);
  - description, activity history, manual status/priority/due/editing from the GUI.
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
| `todo_create` | Create a task in the current project from chat. |
| `todo_update` | Edit title/description/priority/due date or manually override status (done is refused). |
| `todo_start` | Claim a backlog/rework task and move it to `in_progress`. |
| `todo_submit` | Move an in-progress task with no open subtasks into `review`. |
| `todo_request_changes` | Move a task to `rework` and create one fix subtask per entry in `fixes`. |
| `todo_start_subtask` | Move one subtask/fix to `in_progress`. |
| `todo_complete_subtask` | Mark a subtask/fix done; auto-returns a rework parent to review when all are done. |
| `todo_add_subtask` | Add a subtask or a fix to a task. |
| `todo_approve` | Move a reviewed task to `done`, only with `confirmedByUser: true`. |

Additionally, before model calls the plugin injects a compact system context block with the workflow rules and the current project's active tasks (ordered by priority then due date), so the agent always knows what to do next without any `AGENTS.md` setup.

You don't need to name the task id when talking to the agent: ask "do the next task from the todo list" and it calls `todo_next`, claims the task with `todo_start`, submits it to review with `todo_submit`, etc. If you reject it, tell the agent what to fix or use the **Request changes** button in the modal.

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

The OpenCode Desktop app asks to enable **Todo Flow** the first time (it needs the `server-rpc` capability). After that the **Todo** item appears in the sidebar under **Memory**.

## Usage

- **Sidebar → Todo** or **`/todo`** opens the modal.
- **New task**: title, description, priority, due date (quick presets).
- Click a task to open details: status/priority selects, due date editor + presets, title/description save, subtasks & fixes, activity log, delete (with confirmation).
- **Review**: "✓ Looks good — Done" or "Request changes" with one fix per line.
- **Rework**: fix subtasks are shown with their statuses; changes made by the agent update the open modal live.
- **← Projects**: switch to another project or open a board from Home.
- In chat: ask the agent to do the next task, or add/edit a task in words. The agent sees the board automatically.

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
- `gui/init.ts`, `gui/i18n.ts` — Desktop GUI half (sidebar item, `/todo` command, modal); bundled to `gui/init.js` with `npm run build:gui`.
- `tests/` — board workflow tests and multi-instance storage tests.

The GUI types come from `@opencode/plugin/gui-experimental/tsconfig.json`; the server part targets OpenCode's `@opencode/plugin` v2 Promise API and `@opencode/plugin/rpc`.

## License

MIT
