# Project architecture rules

- Use the root next-themes provider and shared ThemeToggle for appearance; persist the preference locally and define theme colors as semantic CSS tokens so pages and dialogs stay consistent.
- Use separate panel-border and control-border tokens rather than foreground colors for outlines, so structural borders can remain subtle without weakening interactive controls.

- Keep alternate task layouts as views over `TasksForTodayContext`, so task data and mutations have one source of truth.
- Empty-space board drops create task-backed groups through the shared task-movement operation; mark existing drop targets explicitly so background drops cannot intercept them.
- Backlog groups come from two sources: task-backed groups (via `daily_tasks.group_title`) and manually created empty groups persisted in `backlog_groups` (merged by `src/lib/backlogGroups.ts`). Never derive a group list from only one source; drop a `backlog_groups` row when its title becomes task-backed.
- Analytics completion duration uses calendar days between saved creation and completion dates; exclude invalid or negative durations because historical imports may not preserve creation dates.
- Task CSV exports paginate all user-scoped daily_tasks rows without deduplication, preserve raw fields alongside shared analytics derivations, and prepare the file before a separate download click to retain mobile user activation.