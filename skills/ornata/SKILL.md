---
name: ornata
description: Read, search, write and organize the user's Ornata notes vault (plain Markdown notes, daily notes, tasks, projects and their issues) through Ornata's MCP tools or the `ornata` command line. Use it whenever a task touches the user's notes or knowledge base — "my notes", "my vault", "Ornata", 笔记, 笔记库, 知识库, 日记, 周报, 会议纪要, 待办, 项目, issue — to find or summarize something in them, write a new note, add to or rewrite part of an existing one, collect or tick tasks, or work through a project's issues.
---

# Ornata: the user's notes vault

Ornata keeps notes as plain `.md` files in `<vault>/notes/`; the file name is
the title and folders are real folders. The user edits them in the app while
you work on the same files, so go through Ornata's tools: they keep the
note's history, rewrite links when notes move, and refuse to overwrite a
change you have not seen.

## First: can you reach it?

1. **MCP tools** (preferred). If tools such as `read_note`, `search_notes` and
   `get_outline` are available, the vault is connected; `vault_info` says
   which vault and what you may do.
2. **Command line.** Otherwise run `ornata vault`. If `ornata` is not found,
   ask the user to install it from Ornata's MCP panel (the plug in the status
   bar → install the command; it links into `~/.local/bin`), or to connect you
   over MCP from the same panel (Connect, then copy the line for your agent).
3. Access is set by the user per vault in Settings → Agents: off, read-only,
   read & write, or full (adds rename, move, delete). If a tool says it needs
   more access, tell the user; don't look for a way around it.

## Tools

| Need | MCP tool | Command line |
| --- | --- | --- |
| What is there | `list_notes`, `search_notes` | `ornata list`, `ornata search WORDS` |
| A long note: headings first | `get_outline` | `ornata outline PATH` |
| One section | `read_section` (heading or line) | `ornata section PATH HEADING` |
| The whole note | `read_note` | `ornata read PATH` |
| Who links here | `get_backlinks` | `ornata backlinks PATH` |
| Show the user a note in the app | `open_in_app` (path, line) | `ornata open PATH --line N` |
| Say what you are doing (shown in the app) | `set_status` (one short line; empty clears) | — |
| Add to a section, or rewrite it | `edit_section` (mode `append` / `prepend` / `replace`) | — |
| Add to the end / replace all | `append_to_note` / `update_note` | `ornata append PATH TEXT` |
| A new note | `create_note` (title, folder, content) | `ornata create TITLE --dir DIR TEXT` |
| Today's note | `get_daily_note`, `add_to_daily_note` | `ornata daily`, `ornata journal add TEXT` |
| Open tasks / tick one | `list_tasks` / `complete_task` | `ornata tasks` / `ornata done PATH LINE TEXT` |
| Projects and issues | `list_projects`, `list_issues`, `next_issue`, `claim_issue`, `set_issue_status`, `set_issue_priority`, `add_decision`, `add_issue`, `move_issue` | — |

Paths are relative to the notes folder, e.g. `projects/app.md`. Lines are
zero-based. Note content is Markdown: link another note as
`[Title](folder/Title.md)` (a vault-relative path; spaces as `%20`), keep any
frontmatter a note starts with, and keep task lines as `- [ ]` / `- [/]` /
`- [x]` / `- [-]` with their tokens (`#tag`, `!high`, `@2026-12-01`, and the
`◷` / `✓` / `✗` times, which the tools write for you).

## Working in someone's notes

- **Read before you write.** For a long note call `get_outline`, then read only
  the sections you need.
- **Pass the rev back.** Reads return a `rev`; give it to the write as
  `expectedRev`. A `conflict` error means the note changed since you read it —
  the user may be typing in it. Read it again and redo the edit; never force it.
- **Prefer adding to rewriting.** Use `edit_section` with `append` rather than
  replacing a section or the whole note. Don't delete, move, rename or rewrite
  what the user wrote unless they asked you to.
- **Show big changes first.** For a change across several notes, or a rewrite,
  call the write with `dryRun: true` and show the user the diff when it is not
  clearly what they asked for.
- **Put new notes where the user said**; otherwise next to related notes, and
  say where.
- **Say what you are doing.** With MCP, call `set_status` with one short
  present-tense line when you start ("Tidying this week's meeting notes") and
  whenever your focus changes; the user sees it in Ornata while you work.
  Clear it (empty text) when you are done.
- **Afterwards, tell the user what changed**: which notes, and what was added
  or changed, and `open_in_app` the note at the place you changed so they can
  see it. Every write keeps the previous text in the note's history, so a
  mistake can be undone from the note's history in the app.
- Don't edit the files under `<vault>/.ornata/` or Ornata's settings.
