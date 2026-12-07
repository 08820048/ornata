# Changelog

All notable changes to Ornata are documented in this file.

## [0.18.0] - 2026-12-07

### Added

- The sidebar reads like a book's index. Notes and folders are listed as a plain index, and a folder's menu has Focus folder: the sidebar then shows only that folder, with Up one folder and Back to all notes to step out. The folder you focused on is remembered per vault.
- Recent and Review views in the sidebar, beside Index. Recent groups notes by when you last changed them — Today, Last 7 days, Last 30 days, Earlier. Review lists the notes agents changed that you haven't opened since.

### Fixed

- Typing `` `code` `` now becomes inline code with an input method (Chinese, Japanese, Korean) too.
- Inline code is also made when you type the closing backtick after the text, not only when the pair is typed in one go.

## [0.17.0] - 2026-12-02

### Added

- See what your agents are doing. While an agent works, the status bar says what it is doing in its own words (agents are asked to say it with the new `set_status` tool) or, when it hasn't said, its last move. Click it to go to that note.
- Agent activity (⌘K → Agent activity, or the list icon beside the status line): everything agents did in this vault, by day and by stretch of work, with how long each took — reads, edits, claims, moves, and calls that were refused. An edit opens as a before-and-after diff.
- When an agent changes the note you have open, the blocks it changed get a faint bar in the margin and its logo; click the logo to compare before and after.
- A note an agent is reading or changing carries its logo in the sidebar, on its tab and above the note. Turn on Follow agents (in the activity window, or ⌘K) and each note an agent edits opens as it edits it.
- For your review: notes an agent changed that you haven't opened since get a dot in the sidebar, and the activity window lists them first.
- In a note's history, versions that hold an agent's changes carry its logo.
- Logos for more agents (Claude Code, Gemini CLI, Roo Code, Kilo Code, Qoder, CodeBuddy, Junie, Goose and others); an agent without one shows its initial instead of a robot.

### Changed

- One Tasks tab for every task. Tasks in the sidebar opens it; the title at the top picks all notes or one project. The sidebar no longer switches between Notes and Projects — a project folder has a small board icon that opens its tasks — and the separate tasks list is gone. The app says "task" everywhere ("issue" is only the agents' word).
- In the Tasks tab, a click (or Enter) opens the note at the task; Space, or the button that shows when you point at a task, opens the side panel; X steps the status.
- The tray is gone: it did nearly what pinned notes do. Tabs left on it come back to the tab strip once.
- The agent log (`.ornata/agent-log.jsonl`) now records every tool call an agent makes and what it says it is doing: tool names, notes and times, never what it read or searched for. It stays on your computer.

### Fixed

- An agent's write to a note you had unsaved typing in was overwritten by the autosave. Now both are kept when they changed different lines; when they changed the same lines your text is kept, the agent's version goes into the note's history, and Ornata tells you.
- A note reloaded after a change on disk keeps the caret where it was.

## [0.16.0] - 2026-12-02

### Added

- Projects: click a card or row (or press Enter) and the part of the note around the task slides in on the right, to read and edit in place. It saves as you pause, and if the note changed meanwhile — in the editor, or by an agent — it tells you and offers to reload instead of overwriting. Double-click or press O to open the note itself.
- Projects work from the keyboard: J / K move, H / L change column on the board, Space steps the status, 1–4 set the priority (0 clears it), C adds a task, Esc closes the panel. The bar at the bottom lists the keys.
- A done card's agent badge opens what that agent changed in your notes while it worked on the task, note by note, as a diff. This covers tasks claimed from this version on.
- A task claimed by an agent that has gone — no longer connected, and the note untouched for an hour — fades and says Unattended; click it to put the task back in To do.
- A task with tasks nested under it shows how many of them are done.
- In a task line, `!h` or `!高` offers `!high`, and `@tom`, `@fri`, `@明天`, `@下周一`, `@+3` or `@12-25` offer the date; Tab takes it. The note keeps the plain form (`@2026-12-04`).
- Search filters: `$updated:7d` (or `today`, or `>30d`), `$task` and `$task:done` for task lines only, `$words:>500` (or `<100`, `100..500`). They combine with words, so `$task !urgent` lists every urgent open task in every project. Typing `$` lists them. The bookmark beside the field keeps a search; kept searches show while the field is empty.
- A tray for tabs: Set aside on the tray (or Set other tabs aside) in a tab's menu closes them into a tray in the sidebar; click one to put it back where it was.
- Library: drag a card onto a folder to move it there, or onto the path at the top to move it up. Rest on a folder and it opens, to carry a card further down.

### Changed

- Clicking a task in the projects tab opens the side panel instead of the note; double-click or O opens the note.

### Fixed

- If Ornata quits while it is opening a note, that note stays closed the next time, with a message, instead of taking the app down again.
- Library cards show images from the web that a note begins with, instead of a gray block. They load only for the cards on screen.

## [0.15.0] - 2026-12-01

### Added

- A search panel (⌘⇧K, "Search all notes" in the sidebar, or "Search all notes for …" in the palette) lists every line that matches, note by note, with the words marked. A note must contain every word, in any order; quotes keep a phrase together. Narrow it to a folder or a tag. Click a line, or use ↑ ↓ and Enter, to open the note there; the results stay in the sidebar.
- Select several notes and folders in the sidebar (⌘-click, ⇧-click or ⇧↑/⇧↓) and move or trash them at once: right-click one of them, drag them onto a folder, or press ⌘⌫.
- The sidebar can be made wider or narrower by dragging its edge; double-click the edge to reset it. Names cut short show in full when you point at them.

### Changed

- Motion, throughout: jumping to a heading, a search hit or a footnote glides there and lands softly instead of cutting, and a hand on the trackpad takes over at once; the caret breathes instead of blinking; hover highlights come in quickly and leave gently; switching the theme crossfades; a line turned into a heading grows into it; and the selection slides as it grows or shrinks. With "reduce motion" on in the system, all of it is instant.

### Fixed

- Counts in the interface showed in braces, such as "{3} of {10}" in the find bar and in the zoom, tag, import and history labels.

## [0.14.0] - 2026-11-30

### Added

- Import from another app (⌘K → Import from another app…). Ornata finds the Obsidian vaults, Logseq graphs and iA Writer folder on your computer, or takes any folder of Markdown files (Typora's, for one), and copies it into a new folder of your vault: wiki links, embeds and relative links become ordinary links, and images come along. The original is not changed.
- Paragraph focus (⌘⇧P): the paragraph you are writing stays clear and the rest fades, in or out of focus mode. Also in the command palette and Settings → Editor.
- ⌘= and ⌘− make the note's text bigger or smaller without touching the rest of the window; ⌘0 puts it back.
- `ornata://` links take you to a place in your vault from other apps (Raycast, Alfred, a bookmark): `ornata://open?note=projects/plan.md&line=12`, `&heading=…`, `?folder=…`, or `ornata://search?q=…`. They only navigate.
- Agents work more safely in your notes: a write that would overwrite a change the agent has not seen (you typing in the note, say) is refused and the agent reads the note again; long notes can be read and edited one section at a time; a write can be tried as a dry run that only shows the diff; and `open_in_app` shows you the note an agent changed. The command line gains `ornata outline`, `ornata section` and `ornata open`.
- An agent skill for Claude Code, Codex and other agents that use skills: `npx skills add 08820048/ornata`.
- A new vault starts with a welcome page, a playground, short guides and an example project, in the app's language.
- After an update, Ornata shows what is new in the versions since the one you last ran.
- Anonymous usage statistics: once a day the app sends how often features and agent tools were used and which settings are chosen. Never note text, titles or paths. Turn it off in Settings → General, or with `DO_NOT_TRACK=1`.

### Changed

- A new app icon: a written O on white porcelain. The installer window has a new background too.
- The default light theme's page is pure white.
- Settings are laid out in cards under a title per page, with a new Vault page (location, import, backup); text size and line width moved to Appearance, and search finds single settings, not just pages.
- Typewriter scrolling now only keeps the line you are writing in the middle; dimming the other paragraphs is paragraph focus (⌘⇧P), which works on its own.
- Typing in long notes is faster: callouts, footnotes, task times, broken-link marks and heading arrows no longer recompute the whole note on every keystroke.

## [0.13.1] - 2026-11-17

### Added

- Ornata is open source, under the MIT License: https://github.com/08820048/ornata
- Windows builds are back: this is the first Windows release since 0.10.1, so Windows users get everything from 0.10.2 to 0.13.1 in one update.

### Changed

- The animated caret is retuned: moves are a little quicker, and each keystroke starts the glide afresh.

### Fixed

- Windows: the Settings window opened blank and could not be closed.
- Windows: the title bar follows the app's light or dark mode instead of the system's.
- Windows: the app icon has rounded corners instead of a hard-edged square.
- Updated libraries with security fixes, among them the zip handling used by backups and KaTeX.

## [0.13.0] - 2026-11-17

### Added

- Library. A new tab, opened from the sidebar, shows the vault as cards: a folder shows the notes you edited last inside it, and they lift and fan out when you point at it; a note is a miniature of how it begins. Click a folder to step in. Cards can be renamed in place, pinned, moved to another folder and deleted.
- Tables: right-click a cell to insert or delete rows and columns or align a column, and use the "+" bars that appear at the bottom and right edge of a table to add a row or a column.
- Callouts. A quote that starts with `[!note]`, `[!tip]`, `[!important]`, `[!warning]` or `[!caution]` is shown with an icon and a label, the same Markdown GitHub and Obsidian use. Insert one with `/callout`.
- Footnotes. `[^1]` shows as a number, pointing at it shows the note, and ⌘-click jumps between the two. `/footnote` inserts both.
- Images: drag the grip on the right edge to resize, add a caption as the Markdown title, and double-click to view larger.
- Rest the pointer on a link to another note to see how that note begins.
- Text size, line width and line height can be chosen in Settings → Editor.
- Typewriter scrolling: in focus mode the line you are writing stays in the middle of the window and the other paragraphs are dimmed. It can be turned off in Settings → Editor.

### Fixed

- Exported PDFs and HTML pages keep the syntax colours of code blocks, and no longer show the copy button.
- ⌘⇧F no longer opens the find bar while switching focus mode.
- A footnote of a single word is no longer dropped when a note is loaded.
- Image captions, widths and paths with spaces are kept when a note is saved.
- A table wider than a narrow pane scrolls on its own instead of making the page scroll sideways.
- Shortcut hints in the status bar are no longer cut off mid-word in a narrow window.

## [0.12.2] - 2026-10-27

### Added

- Add tasks from the list view: a "New task" button at the top of a project's list, next to the board's "+" on each column.
- Turning an issue into its own page now takes the decision notes under it along to the new page.
- "Copy for an agent" includes the other notes that link to the issue's page.
- Typing `[-] ` to cancel a task now records when it was canceled, like ticking a task records when it was done.
- Agents can reorder issues over MCP and the command line with the new `move_issue` tool.

## [0.12.1] - 2026-10-27

### Added

- Reorder the board by dragging. Drop a card onto another card of the same column and note and its task line moves there, together with the notes indented under it. In In progress, cards can only trade places within the same priority.
- Right-click a project in the sidebar to rename it (its folder is renamed) or remove it from your projects (the notes stay).
- Agent logos now show their own brand colours, and Pi is recognised.

## [0.12.0] - 2026-10-26

### Added

- Projects. Right-click a folder and mark it as a project: its notes' task lines become issues, shown in a Projects tab as a list grouped by note or as a board with Todo, In progress, Done and Canceled columns. Drag a card to change its status, click a status to cycle it, right-click for any status or priority, and use "+" on a column to add a task straight into it. Nothing is stored outside your Markdown. The sidebar switches between Notes and Projects, and the switch now glides with a spring.
- Task statuses in the editor: type `[/] ` for in progress and `[-] ` for canceled (the slash menu has both too), next to the usual `[ ]` and `[x]`.
- Issues carry a priority (`!urgent`, `!high`, `!medium`, `!low`), a due date (`@2026-11-10`), tags, and the times they were created, finished or canceled.
- Right-click an issue and choose "Turn into issue page" to give it its own note in the project's `issues/` folder. Select text in any note and use "Create issue" to capture it into a project.
- Agents can work the board over MCP and the command line: list projects and issues, get the next issue, claim one, change status or priority, add decision notes and add issues. A claimed issue shows the agent's own logo, and when the agent finishes it, the done card keeps a badge saying who did it.
- A new project gets PRD and Bug report templates.
- Switching to a note, for example by changing tabs, opens its folders in the sidebar and scrolls to it.

### Removed

- The Inbox quick capture. Projects replace it.

## [0.11.0] - 2026-10-24

### Added

- Automatic backups. In Settings › General, choose a folder (iCloud Drive and Dropbox are offered when you have them) and Ornata saves a dated zip of your notes and images there about once a day, in the background. It keeps the last 7 days, 4 weeks and 6 months and cleans up the rest, touching only its own files. History snapshots aren't included. To restore, unzip a backup — it is your vault folder as it was.
- A failed backup is reported with the reason, in a notification and in Settings.

## [0.10.2] - 2026-10-24

### Changed

- Notifications now look like the rest of the app: the same surface, border, corner radius and shadow as menus, in every theme. In Paper Textured they sit under the paper grain instead of floating above it.
- The sidebar has one header row (your vault name with the sort, tag, new note and new folder buttons) instead of two, and a clearer sort icon.
- Keyboard hints in the status bar are one key cap per shortcut, easier to read; the command palette's shortcuts and the Find bar got the same care.
- The outline ticks on the right edge are longer and clearer, with a wider hover area.
- The link graph has a graph icon instead of a share icon.
- Settings: the five dark theme cards fit on one row; the MCP command wraps instead of scrolling, and its copy button no longer covers the text.
- The theme switcher in the status bar has clearer mode icons and two-tone theme swatches, and Paper's hand-drawn sidebar edge is lighter.

## [0.10.1] - 2026-10-24

### Fixed

- Typing a heading with a Chinese (or other) input method: after `## `, choosing a candidate with Space could split the heading, leaving the pre-edit letters in it and putting the typed text on a new line below. The text now stays in the heading.

## [0.10.0] - 2026-10-23

### Added

- Themes: pick a colour scheme for light mode and another for dark mode in Settings › Appearance. Light: Default, Paper, Paper Textured. Dark: Default, Basalt Bedrock, Tokyo Techno, Early Ember, Neon Noir. Paper has hand-drawn rules and a block caret; Paper Textured adds a paper grain. Basalt and Neon Noir use a block caret too.
- A palette icon in the status bar switches light / dark / auto and the colour scheme without opening Settings.
- The status bar shows the cursor's line and column next to the history button and word count.
- A new version now announces itself in the status bar, left of the cursor position, instead of at the bottom of the sidebar.
- Tick off tasks from the Tasks panel, and untick them again.
- Icons in the tab context menu.

### Changed

- Notes are set in Cascadia Code (CJK falls back to PingFang) with a slashed zero; code uses Fira Code. Interface icons are now Tabler icons.
- Light and dark colours were reworked: sidebar, editor, status bar and menus each have their own surface, and bold text stands out in dark mode.
- Settings has fewer pages: the vault moved into General and image upload into Editor.

### Fixed

- Typing in a large vault no longer re-scans every note on each autosave, and backlinks, search, mentions and tasks no longer freeze the window while they run.
- Typing in a very long note no longer converts the whole document to Markdown on every keystroke.
- The app is about 10 MB smaller.

## [0.9.0] - 2026-10-18

### Removed

- AssistantPi, the built-in assistant, and the Pi runtime it shipped with (about 67 MB). Use any AI agent you like through MCP or the `ornata` command line instead — Claude Code, Codex, Gemini CLI, Cursor, and others work on the same vault with the access you set per vault. The Ask AI button on selected text is gone with it. Model connections saved by AssistantPi are no longer read; any API keys it stored in the macOS Keychain stay there until you delete them in Keychain Access.

## [0.8.1] - 2026-10-18

### Fixed

- A note with several code blocks could crash Ornata the moment it opened ("undefined is not an object"), and kept crashing on every launch because the note was restored. Code blocks now wait for the document to finish building.

## [0.8.0] - 2026-10-18

### Added

- Split view: open notes side by side, up to four panes. Each pane has its own header with history arrows, breadcrumb, and actions. Drag the dividers to resize; adding or closing a pane shares the width evenly again.
- Open a note to the side from the command palette (⌘↵), a tab's or file's context menu, or by ⌘-clicking a link. The pane menu can split, swap with the next pane, or jump to a pane; ⌘1–⌘4 and ⌘. move between panes.
- Back and forward through the notes you visited, with ⌘[ and ⌘]. In a split, every pane keeps its own trail, so the arrows only move the pane they sit in; a step that would land on a note open in another pane skips past it. Splitting starts the new pane's trail fresh, swapping panes moves a trail with its pane, and clicking another pane only moves focus.
- Split layouts survive a restart: the panes, their widths, and each pane's back/forward trail come back. Panes whose note was deleted meanwhile are dropped.
- Focus mode (⌘⇧F) hides the sidebar and fades the tab strip and header until you point at them.
- Fold a heading's section with the arrow beside it.
- Move the current block or list item up and down with ⌥↑ and ⌥↓. In a list or task list it moves that item among its siblings; elsewhere it moves the whole block. One undo puts it back.
- Code blocks fold by indentation: hover a block and use the arrow in its gutter to hide a function or branch, and the block's own arrow collapses it to its first line. Folding only changes what you see; copying still copies everything. Click the language label for a menu to select the block, copy it, collapse it, or change its syntax highlighting.
- Type `@` to insert a link to today's, tomorrow's, or yesterday's daily note. A daily note that doesn't exist yet is created from your daily template when you open the link.
- Search finds titles from shorthand: `prjroad` matches "project roadmap". Exact matches still rank first.
- A shortcut bar along the bottom shows the keys that matter for the current view. Hide or show it from the command palette.
- The sidebar has quick rows for daily notes and tasks.
- A + appears in the left margin of an empty line, while the caret is on it or the pointer is over it. Click it to open the same suggestion menu as typing `/`.
- Type `/code` to pick a code block by language — C, C++, C#, CSS, Dart, Go, Lua, PHP, Python, R, Ruby, Rust, SQL, TypeScript, Mermaid, and more. The menu now shows what typing at a line's start would do, such as `#` for a heading.
- Syntax highlighting for Lua, PHP, R, Dart, Ruby, TOML, and Dockerfile, plus HTML in the language list.
- Let any AI agent work on your vault without opening Ornata. `ornata mcp` is an MCP server over stdio (Claude Code, Codex, Gemini CLI, Cursor, and others), and the same tools are available as commands: `ornata search`, `read`, `tasks`, `backlinks`, `daily`, `journal add`, `capture`, `create`, `append`, `done`. Text can be piped in.
- Ornata can serve MCP itself on a local port. Connect and Disconnect from MCP Settings, then add it to an agent with the one line shown there — no command line tool to install. The port only listens on 127.0.0.1, every request must carry an access token (regenerate it from the panel), and requests from web pages are refused.
- Agents only see notes that really live in the vault: a symlink in `notes/` pointing outside it is refused, and left out of lists, search, and tasks.
- The plug in the status bar turns green while the server is on or an agent is connected over stdio, and opens MCP Settings. Settings has a matching Agents page with setup commands for Claude Code, Codex, Gemini CLI, Cursor, and Claude Desktop, and an optional install of `ornata` into `~/.local/bin`.
- Agent access is set per vault in Settings — off, read only, read & write, or full access — and defaults to read only. It is set only in Ornata, and an agent's launch options can only lower it. Edits keep the previous version in the note's history; deletes go to the Trash.
- Type `* ` at the start of a line to start a to-do. `- ` and `+ ` still make bullets, and inside a list nothing changes.

### Changed

- A single teal accent in the editor: note links, checked tasks, the text caret and selection, and the quote bar. The rest of the interface stays monochrome. Links to notes that don't exist are still gray and dashed.
- Editor text and note titles use Space Grotesk; Chinese falls back to the system font.
- The sidebar toggle is a round arrow on the sidebar's edge instead of a button in the tab strip.
- The note's top-right buttons share one quiet style. Copy path moved into the ··· menu, which also has Focus mode.
- The shortcut list in Settings is complete.

### Fixed

- A note that is open when an agent or another program changes it on disk now reloads, unless you have unsaved typing in it. Before, the next autosave could write over what had just been added.
- The + in the margin is no longer clipped in narrow windows.

## [0.7.0] - 2026-09-28

### Added

- AssistantPi keeps the conversation for each vault. Start a new chat, or reopen an earlier one.
- One-click undo for notes AssistantPi edited or created. If you changed the note after that, undo refuses and points you at history.
- Type `@` to attach another note. Linked notes can also include the notes this one links to and from, as paths and titles only.
- Summarize, Suggest links, and Extract tasks appear when a note is attached and the composer is empty. Suggest links and Extract tasks only propose changes.

### Fixed

- AssistantPi's read, grep, find, and ls stay inside the vault, including paths that follow a symlink out of it.
- Approval cards show the shell command, a before/after diff for an edit, the body of a new note, and the path for delete, rename, and move.

### Changed

- The editor tab strip uses the same panel tone as the sidebar.

## [0.6.0] - 2026-09-28

### Added

- Relationship graph: open the vault graph in a tab, or the current note's neighborhood at the bottom of the note. Folder colors, drag, search, and link direction.
- Export a note to PDF, HTML, or rich text. PDFs include heading bookmarks, paper size and margin settings, and Show in Finder when the export finishes.
- Per-note history snapshots, with a diff and restore.
- Multi-term vault search, plus find and replace in the open note.
- Tags, daily notes, templates, and pinned notes.
- Heading links (`path.md#heading`) and link rewrites when a note is renamed or moved.
- Global quick capture into Inbox.
- Open tasks: one list of every unchecked `- [ ]` item across your notes, from the sidebar or ⌘K. Tick a task to mark it done in its note, or click it to open the note.
- Linked mentions: the bottom of each note lists the notes that link to it (markdown or `[[wiki]]` links), including unlinked mentions, with the linking line as context.
- Sort the note tree by modified time.
- Cleanup of unreferenced images in the vault.

### Removed

- The standalone Todos and Bookmarks pages, their sidebar previews, ⌘K entries, and AssistantPi tools. Ornata now focuses on notes; use Markdown task lists and links inside notes instead.

### Changed

- On first launch after upgrading, existing `.ornata/todos.json` and `.ornata/bookmarks.json` are converted into `Todos.md` and `Bookmarks.md` notes, and the old files are kept as `*.archived`.

## [0.5.1] - 2026-09-21

### Added

- Mouse-wheel scrolling for the editor tab strip: a vertical wheel pans the open tabs left and right, and the active tab scrolls back into view when you switch.

### Changed

- A new app icon across the app, Dock, and website.

## [0.5.0] - 2026-09-21

### Added

- **Animated cursor**: the caret glides between positions with a damped spring and a subtle four-corner deformation, adapted from Zed. Toggle it in Settings → Editor; honors reduced motion.
- **Standalone settings window**: a resizable, searchable two-pane window (General, Appearance, Editor, Image, Vault, Shortcuts, Updates) that replaces the old modal and stays in sync with the main window.
- **Custom image upload**: run your own uploader (e.g. PicGo) so pasted images are hosted automatically. The image lands locally first, then the hosted URL replaces it in place; failures keep the local copy.
- **Inline image source**: click an image to edit its Markdown `alt`/URL in a bar beneath it, Typora-style.
- A serif reading font for the note body.

### Fixed

- Pasted images now work in the macOS webview by reading `clipboardData.items` (which WKWebView uses instead of `.files`).
- Inserting a pasted image no longer silently drops it when the schema predates the transient upload attribute.

### Changed

- Removed the pointer cursor trail that interfered with text selection.

## [0.4.0] - 2026-08-29

### Added

- Smooth editor cursor trail that follows the pointer with spring physics, honoring reduced-motion settings.
- Text edit trail: short insertions and deletions animate as they land, and the caret gains a tapered line look.

## [0.3.0] - 2026-08-29

### Added

- Migrated fenced code blocks to Shiki with dual light/dark themes and syntax highlighting for 20 programming languages.

### Changed

- Refined code-block and Mermaid surfaces so they blend more naturally with the editor in both color modes.
- Kept Agent status visible above the composer, added compact Thinking Orbs for ready/connecting/working states, and removed decorative gray icon circles.
- Enlarged the settings dialog for more comfortable configuration.

## [0.2.0] - 2026-08-28

### Added

- Added an **Ask AI** action to the text-selection toolbar. It opens an inline prompt and sends the request, selected text, and current note to AssistantPi when submitted.
- **LaTeX math rendering**: inline `$…$` and block `$$…$$` formulas via KaTeX. Click a formula to edit its LaTeX source in place — Enter or clicking away re-renders, Escape cancels.
- **Mermaid diagrams**: fenced code blocks tagged `mermaid` render as flowcharts, sequence diagrams, and more, themed to match light/dark.
- **Agent tools**: AssistantPi now ships read/grep/find/ls over the vault, a host shell (permission-gated: blocked in read-only, approval in ask-to-edit, auto in full access), web search, and web fetch — so it can answer questions beyond the vault.
- **Agent presence**: thinking-orb animations mirror the in-flight tool; the current-note attachment is dismissible; the panel drops divider noise for whitespace-driven layout; run status dots read green while working.
- **Live external changes**: a file watcher now pushes vault changes to the sidebar in real time (editors, iCloud sync, git) instead of waiting for window focus.

### Fixed

- Closed a gap where ask-to-edit mode ran agent shell commands without the required approval.
- Pasted images are now capped at 20 MB.

### Changed

- Rust dependency security advisories resolved (tauri 2.11.5, quinn-proto, rustls-webpki and more); the remaining glib/rand alerts are upstream-pinned with no fix available.
- The agent trace shows the latest eight tool calls with a reveal for earlier steps, keeping long sessions fast.
