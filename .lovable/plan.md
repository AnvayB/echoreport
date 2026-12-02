# PRD: Echo Report Local (macOS desktop, offline, no AI, no login)

## 1. Product summary
A personal productivity journal and task tracker that runs as a double-clickable macOS app. It opens straight into the dashboard, connects automatically to one local database file, and saves every change instantly. There are no accounts, cloud services or AI calls. A new user gets an empty, ready-to-use database on first launch; the original owner points the app at the database seeded once from the CSV export.

## 2. Goals and non-goals
Goals: identical look and workflow to the current web app; zero import/export in daily use; fully deterministic logic; shareable as one app bundle.
Non-goals: Project Hub (removed), login, multi-user, sync, AI/LLM features, mobile.

## 3. Launch and database behaviour
- Launch from Applications/Dock/Spotlight; window opens to the dashboard in under 2 seconds.
- Database: single SQLite file. Default location `~/Library/Application Support/EchoReport/echoreport.db`.
- First launch: if no saved path and no file exists, show a one-time welcome screen with two choices: "Start fresh" (create empty database with defaults) or "Use existing database file" (file picker). The chosen path is saved in app preferences; every later launch connects to it silently.
- Settings > Database: shows current file path, "Change database file", "Reveal in Finder", "Back up now" (timestamped copy beside the file).
- Every edit is written immediately in a transaction (WAL mode); closing the window loses nothing. Automatic daily backup, keep last 14.
- Schema versioning: a `schema_version` table and ordered migrations run on startup.
- One-time seed for the owner: "Import tasks from CSV" in Settings (used once to create the owner's database from the existing export; not part of daily use).

## 4. Data model (SQLite)
- `tasks`: id (uuid text), text, status (pending|completed), task_date (date the task is scheduled/completed), bucket (backlog|today|tomorrow|this_week), group_title (nullable), analytics_group (nullable, legacy historical label), important (bool), created_at, completed_at, sort_order, source (manual|entry|import).
- `backlog_groups`: id, title (unique), sort_order, created_at. Groups shown = union of these rows and distinct non-empty `tasks.group_title`; delete a row once its title has tasks.
- `group_rules`: id, group_title, keyword/alias (case-insensitive), priority.
- `daily_entries`: entry_date (unique), content, updated_at.
- `entry_drafts`: entry_date, content (unsaved free-text drafts).
- `email_templates`: id, name, body, is_default.
- `people`: name (unique), kind (whitelist|blacklist), created_at.
- `dismissed_duplicates`: task_a, task_b.
- `settings`: key, value (theme, column preferences, last view, etc.).

CSV import mapping: every exported column maps to the fields above; keep raw fields, `!! ` prefix becomes `important = true`, preserve created_at and task_date exactly so analytics and completion times match.

## 5. Screens and features

### 5.1 Header
App title "Echo Report" left; right icons: theme toggle (sun/moon), Analytics, Settings. No sign-out, no Project Hub.

### 5.2 Dashboard (3 columns on wide screens; 2 then 1 on narrow)
- Column 1: week navigator (prev/next arrows, week label), 5 weekday cards Mon–Fri with dot when an entry exists, today highlighted, selected day outlined; below it "Completed Yesterday".
- Column 2: Tasks panel (Backlog collapsible with rotating arrow, above Today; Tomorrow; This Week) and the Daily Entry panel.
- Column 3: Weekly Report generator, then "Completed Today".
- Tasks panel header: info (i) popover explaining scheduling words, IMPORTANT, and @mentions; dice button; expand-board button.

### 5.3 Task behaviour
- Add More Tasks textarea with voice input (macOS dictation/Web Speech, appends text). Ctrl/Cmd+Enter submits; Enter adds a newline.
- One line = one task. Commas never split a task.
- Trailing word "IMPORTANT" (any case) is stripped and marks the task important; important tasks render bold.
- Scheduling keywords at end of line: "today", "tomorrow", "this week"; default goes to backlog. On Fridays, Tomorrow means Monday and This Week means next week (label shows "Monday"/"Next Week").
- Check to complete (sets completed_at, task_date = selected day). Delete via x. Inline edit.
- Right-click menu: Edit, Mark as important / unimportant, Move to Today/Tomorrow/This Week/Backlog group, Tag word as Person / Remove Person tag.
- Drag and drop between all sections and groups.
- Age pill near the right edge, beside delete: days since created. Colours: up to 6d green, 7–13d amber, 14–27d orange, 28–59d red, 60–89d maroon, 90d+ grey.
- Unsaved Add More Tasks and Daily Entry text persists across window switches and restarts.

### 5.4 Group routing (deterministic)
On create or when moved out of Today without a target group:
1. Explicit tag in text, e.g. `#CSP` or `[Tickets Timeline]` → that group.
2. Keyword/alias rules from `group_rules` (e.g. CSP → "CSP - overall"; "tickets timeline"/TT → "Tickets Timeline"; PH/"project hub" → "Project Hub"; SQE/"sales quote engine" → "Sales Quote Engine"); highest priority, then longest match wins.
3. Word-overlap with existing group titles above a threshold.
4. Otherwise "Uncategorized"/ungrouped.
Settings has a rules editor (group, keywords). Users create and rename groups themselves.

### 5.5 Expanded Backlog board (toggle)
Full-window overlay; each group is a panel in balanced columns sized to the screen (distribute by estimated height; Tomorrow always last in the rightmost column). Also Today, Tomorrow, This Week panels. Drag tasks between panels; drag a panel by its title bar to reorder; drop on empty space creates "New Group" (rename inline, persisted); "+ group" creates an empty group. Floating bottom-centre Add More Tasks bar, collapsible to a pill. Header has dice and close. Thin rounded scrollbars inside panels.

### 5.6 Dice picker
Opens a modal with a random pending task, weighted toward recently added (exponential decay, 7-day half-life). Buttons: "Roll again", "Let's do it" (moves to Today).

### 5.7 Duplicate detection (client-side)
Compare pending tasks ignoring case, punctuation and the important flag; normalised similarity (token Jaccard plus edit distance) ≥ 0.85 flags a pair. Banner "Possible duplicate" with "Keep this one" (deletes other) and "Keep both" (stores dismissal).

### 5.8 Person pills
Rendered as small outlined rounded pills inline in task text.
1. `@Name` → pill immediately, name added to whitelist (the @ is hidden in display).
2. Whitelisted names pill anywhere; capitalised words after communication verbs (email, call, ping, sync with, meet with, ask, tell, remind, talked to, follow up with) pill unless blacklisted, and are auto-added to whitelist.
3. Right-click word: Tag as Person / Remove Person tag (updates lists).
Never pill weekdays, months, sentence-initial verbs, ALL-CAPS acronyms, or blacklisted terms (seed: Jira, Arteris, HubSpot, CSP). Possessives ("Gilles's") pill the name only. Settings has a People manager for both lists.

### 5.9 Daily Entry (end of day)
Free-text box per selected day; draft autosaves. "Process" converts lines deterministically: lines starting with or containing done/completed/finished/fixed/sent/past-tense verbs become completed tasks for that day; others become pending tasks, scheduled by keywords. Prefix words like "- ", "•" are stripped. Text is kept as written (no rewriting). Raw entry saved to `daily_entries`.

### 5.10 Weekly Report
Week scope Mon–Sun. Chosen template plus completed tasks and remaining (carryover) tasks, grouped by backlog group with headings; important first. Template placeholders: {{week_range}}, {{completed}}, {{remaining}}, {{completed_by_group}}, {{remaining_by_group}}, {{name}}. Template selector; presets including "Standard — Grouped by Backlog Projects" and a customer-grouped example; "Browse Examples" dialog in Settings. Actions: Copy (primary), Download (.txt), Open in Outlook Web (prefilled subject "Weekly Report – {{week_range}}" and plain-text body, no Markdown symbols).

### 5.11 Analytics page
Range filter: 1 week, 30 days, This month, All time. KPIs: total completed, daily average, current streak, top group, important count. Charts: line chart of completions over time per top 6 groups plus Other (daily buckets, weekly when range exceeds 45 days); horizontal bar by group; share-of-work donut; average completion days by group (calendar days created → completed, exclude invalid or negative) with measured counts; expandable group list with tasks. Group used = group_title for tasks on/after 2026-10-15, else analytics_group, else keyword rules, else Uncategorized. 12 distinct chart colours that work in both themes.

### 5.12 Settings
Profile name (for templates), email templates, group rules, People lists, theme, database section, CSV import (one-time) and CSV export of all tasks.

## 6. Design system
- Clean, dense, calm. System sans font (SF Pro), small text sizes, rounded-lg panels, subtle borders.
- Light: white/near-white surfaces, near-black text, black primary buttons.
- Dark: charcoal (not black) layered surfaces, dimmed off-white text (~82% lightness), muted green primary, understated panel borders, slightly stronger control borders, desaturated status colours. Text contrast ≥ 4.5:1, controls ≥ 3:1.
- Theme toggle persists locally; default light.

## 7. Technical details
- Stack suggestion: Tauri (Rust shell, small bundle) or Electron, with React + TypeScript + Vite + Tailwind; SQLite via the shell (tauri-plugin-sql or better-sqlite3 in the main process) exposed through a narrow typed API; recharts for charts; a drag-and-drop library such as dnd-kit.
- All logic (routing, parsing, duplicates, names, analytics, report building) as pure functions with unit tests.
- Packaging: signed or unsigned .app inside a .zip/.dmg; first-run creates the database, so anyone can use it from scratch.
- Clean-room: build from this spec and screenshots only, without copying source.

## 8. Acceptance criteria
- Double-click opens the dashboard connected to the saved database with no prompt after first run.
- Quit and relaunch: all tasks, groups, drafts and theme unchanged.
- Owner database shows the same task count and analytics totals as the CSV export.
- No network requests during normal use.

## 9. Screenshots to supply to the builder
Dashboard (light and dark), expanded backlog board, task right-click menu, dice modal, duplicate banner, weekly report panel, Analytics page (full scroll), Settings page, info (i) popover.
