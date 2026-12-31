# Known issues and API pitfalls

## Desktop plugin dialog text fields never focus / never receive typing (#74815)

**Symptom:** in an OpenCode Desktop GUI plugin, an `AddDialog` renders `ui.field` with a placeholder, but the field never takes focus, clicks do nothing, and keys do not reach it. Buttons in the same dialog still work.

**Known upstream issue:** [anomalyco/opencode#74815 — desktop: plugin dialog text fields never take focus or clicks (2.6.6)](https://github.com/anomalyco/opencode/issues/74815) (closed; root cause diagnosed in the comments).

**Cause:** wrapping `ui.field` in a `view.Memo(...)` whose version key does not include the editor's `editor.Version()`. On the commit where focus moves into the field, the memo hits its cached snapshot and drops the editor dependency; Rune then considers the field unfocusable (and on later renders the cached text/focus snapshot is stale).

**Rule for this plugin (and any other GUI plugin):**

- If a `view.Memo` wraps `ui.field`, include **every** used `editor.Version()` in the memo version key, or do not use `view.Memo` around the fields at all (the outer surface memo already tracks `Dep::Editor`).
- Our dialog memo key is `dialogVersion()` in `gui/init.ts`: it combines `changed.Version()` with `Version()` of every `ctx.CreateEditor(...)` editor (`searchEditor`, `taskTitleEditor`, `taskDescEditor`, `fixesEditor`, `newTitleEditor`, `newDescEditor`, `newSubtaskEditor`).
- When adding a new `ui.field`, add its editor to `dialogVersion()` immediately.

**Why it matters here:** our Create/Edit forms have title, description, subtask and fixes text fields, plus the search field. Without `editor.Version()` in the key, none of them could be typed in on Desktop.

## No native calendar/date-picker widget in the GUI plugin API (contract 1.22)

The Psychoscript UI API exposes text fields, selects, buttons, etc., but no native date/calendar picker. We do not rely on a browser `<input type="date">` or on typing a date: due dates are chosen only through the calendar icon and an **inline button calendar** (month navigation + day buttons). Today's day is highlighted (accent border/fill/bold) and creation defaults the due date to today. Text fields are used only for title, description, search, and subtask/fixes text.

## Unknown built-in icon names fall back to a generic file icon

In OpenCode Desktop, an `IconName` that is not present in the host icon catalog renders as a generic file glyph instead of an obviously missing icon. To avoid relying on host catalog details (and to keep a calm two-tone palette), all Task control icons are **plugin-owned SVGs** in `gui/icons/` (referenced as `opencode-todo-flow:tf-*`): statuses (`backlog`, `in-progress`, `review`, `rework`, `done`), priorities (`urgent`, `high`, `medium`, `low`), calendar, edit, trash and calendar arrows. Only semantic status colors are used (backlog gray, in progress blue, review yellow, rework red, done green; urgent red; other priorities neutral); selected states use the neutral `surface-selected` / `border-strong` tokens.

## Plugin server can be loaded in more than one location/instance

The server part may exist as multiple instances (per location/project/runtime), so a long-lived in-memory board cache is unsafe: the RPC half and the tool half can see different cached copies. `TodoService` therefore treats `ctx.storage` as the single source of truth and re-reads `board:<projectId>` on every read/mutation. There is a regression test for this in `tests/service.test.ts`.

## Local numeric IDs

Task ids are plain local project numbers (`1`, `2`, …), each project starts from 1; subtask ids are `1.1`, `1.2`. `normalizeBoard` migrates older stored `T-1` / `T-1.2` ids (and activity notes) on read; `normalizeTaskId` / `normalizeSubtaskId` still accept `T-…` input for tool calls.

## Title is optional, description is required

Since the Tasks update, `title` may be empty and `description` must be a non-empty string (validated in `src/board.ts`, RPC schema, tools and GUI). Display headings fall back to the first line of the description.
