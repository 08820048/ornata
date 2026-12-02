# Ornata

**Markdown notes you share with your AI agents.**

Ornata is a local-first notes app for macOS and Windows where the agents you already use (Claude Code, Codex, Cursor, …) can work in your notes safely, and you can see what they did: access you set per vault, writes that never overwrite a change the agent hasn't seen, history for every edit, tasks that show what the agent changed, marks on the lines it just changed, and a log of everything it did. It is free and open source (MIT).

No accounts.
No cloud.
No sync (for now).

Your notes live on your computer as plain `.md` files. Ornata simply makes writing and finding them fast.

---

## Installing

Download Ornata from [ornata.app](https://ornata.app):

- **macOS 12 or later (Apple Silicon)** — open the `.dmg` and drag Ornata to Applications. Builds are signed with an Apple Developer ID and notarized by Apple.
- **Windows 10 or later (64-bit)** — run the installer. It is not code-signed yet, so SmartScreen may ask you to confirm.

The same installers, with checksums, are attached to each version on [GitHub Releases](https://github.com/08820048/ornata/releases). The app keeps itself up to date from a signed update feed.

---

## Features

- **WYSIWYG markdown editor** — write in a rich editor, saved as clean markdown on disk
- **Folders & subfolders** — organize notes in real, Finder-visible folders; drag to move, or select several (⌘/⇧-click) to move or trash at once
- **Library** — browse the vault as cards: folders that show the notes inside them, and notes as miniatures of how they begin; drag a card onto a folder to move it
- **⌘K command palette** — jump to any note or folder instantly
- **Instant search** — title + content, ranked, in milliseconds; a search panel (⌘⇧K) lists every matching line by note, narrowed by folder or tag or by `$` filters (`$updated:7d`, `$task`, `$words:>500`), and searches can be kept
- **Quiet UI, your theme** — light, dark, or follow the system, with a colour scheme for each (Default, Paper, Paper Textured; Default, Basalt Bedrock, Tokyo Techno, Early Ember, Neon Noir), switchable from the status bar; one accent per theme for links, checked tasks, and the caret
- **Portable vault** — plain files, no IDs, no frontmatter, no lock-in
- **Import from another app** — ⌘K → "Import from another app…" finds your Obsidian vaults, Logseq graphs and iA Writer folder (or any folder of Markdown, e.g. Typora's) and copies them into a new folder, with `[[wiki]]` links, embeds and images converted; the originals are not changed
- **Split view** — up to four notes side by side, each with its own header; drag the dividers to resize
- **Tasks and projects** — every task line in your notes, on a list or a board, for the whole vault or for a folder you mark as a project; statuses, priority and dates live on the task line (`!h` and `@fri` complete with Tab); a side panel edits a task's section in place, the whole view works from the keyboard, and agents can claim and finish tasks — then show you what they changed
- **Works with any AI agent** — an MCP server and a command line, with access you set per vault (see below)

---

## Vault model

Pick any folder on disk as your vault:

```
<vault>/
├── notes/          plain .md files — filename is the title, folders are real folders
└── .ornata/        app data: pasted images, note history, templates, a log of agent writes
```

Notes are addressed by path, never by ID. Deletes go to the OS trash. Edit notes externally (vim, VS Code, whatever) — Ornata picks up changes on window focus.

---

## Command line & MCP

Ornata can be driven by any AI agent that speaks [MCP](https://modelcontextprotocol.io) (Claude Code, Codex, Gemini CLI, Cursor, VS Code, Claude Desktop, …) and from a terminal. The tools are the same either way: list, read, and search notes, a note's outline and one section of it, backlinks, open tasks, daily notes; and, if you allow it, create, update, append, edit one section, tick tasks, rename, move, and delete. A read returns the note's `rev`; a write that passes it back is refused if the note changed in the meantime (you may be typing in it), and `dryRun` returns the diff a write would make without making it.

**Connect an agent.** Click the plug in the status bar (or ⌘K → "MCP settings"), press **Connect**, and copy the line for your agent. It carries the access token the server requires, for example:

```bash
claude mcp add ornata --transport http http://127.0.0.1:13200/mcp --header "Authorization: Bearer <token>"
```

The server runs inside the app on `127.0.0.1` only, so Ornata has to be open. To work with Ornata closed, let the agent start it over stdio instead — the executable is the app itself:

```bash
claude mcp add ornata -- "/Applications/Ornata.app/Contents/MacOS/Ornata" mcp
```

**What an agent may do** is set per vault in Settings → Agents (or the MCP panel): *off*, *read only* (the default), *read & write*, or *full access* (adds rename, move, delete). It is set only in Ornata — an agent's launch options can only lower it. (An agent that can run shell commands can edit any of your files, Ornata's settings included; the level is a boundary for agents that work only through these tools.) Edits keep the previous version in the note's history; deletes go to the OS trash. Every request must carry the token (regenerate it from the panel if it leaks), and its `Host` and `Origin` are checked so web pages can't reach the server. Agents only ever see notes that really live in the vault: a symlink in `notes/` that points elsewhere is refused.

**From a terminal**, install the `ornata` command from the MCP panel (it links to `~/.local/bin`), then:

```bash
ornata search "roadmap"
ornata tasks
echo "ship it" | ornata journal add     # append to today's note
ornata help
```

**Links into Ornata.** `ornata://open?note=projects/app.md&line=12` opens a note at a line (or `&heading=Goals`), `ornata://open?folder=projects` shows a folder in the library, `ornata://search?q=roadmap` opens the palette with that search — for Raycast, Alfred, a browser bookmark or another app. They only navigate; nothing is written. Agents get the same through `open_in_app` / `ornata open <path> --line N`, to show you what they changed.

**Agent skill.** For agents that use skills (Claude Code, Codex, …), [`skills/ornata`](skills/ornata/SKILL.md) teaches them to reach for these tools when you ask about your notes, and how to work in someone's vault: read first, pass the `rev` back, add rather than rewrite, dry-run big changes, say what changed.

```bash
npx skills add 08820048/ornata
```

Code lives in `src-tauri/src/cli/`: `tools.rs` is the shared tool set, `mcp.rs` the protocol, `http.rs` the local server, `commands.rs` the CLI.

---

## Building from source

Requirements: [Bun](https://bun.sh) and [Rust](https://rustup.rs) (the version is pinned in `rust-toolchain.toml`), plus the platform's build tools: Xcode Command Line Tools on macOS, or Visual Studio Build Tools ("Desktop development with C++") and WebView2 on Windows.

```bash
bun install
bun tauri dev      # run the app
```

Checks (CI runs the same on macOS and Windows):

```bash
bunx tsc --noEmit
bun test
cd src-tauri && cargo clippy --all-targets -- -D warnings && cargo test
```

Build a local bundle:

```bash
bun tauri build    # .app/.dmg on macOS, the NSIS installer on Windows, under src-tauri/target/release/bundle
```

A build you make yourself is unsigned. If you publish a fork, give it its own name, icon and update server; see [TRADEMARKS.md](./TRADEMARKS.md).

### Signed releases

Releases use two independent signatures: Apple Developer ID signing and notarization for macOS trust, plus the Tauri updater signature for update integrity. Configure these environment variables outside the repository:

```bash
export APPLE_SIGNING_IDENTITY="Developer ID Application: ..."
export TAURI_SIGNING_PRIVATE_KEY="/secure/path/to/ornata.key"
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="..." # when applicable
```

For notarization, provide either App Store Connect API credentials:

```bash
export APPLE_API_ISSUER="..."
export APPLE_API_KEY="..."
export APPLE_API_KEY_PATH="/secure/path/to/AuthKey_....p8"
```

Or Apple ID credentials:

```bash
export APPLE_ID="..."
export APPLE_PASSWORD="..."
export APPLE_TEAM_ID="..."
```

Then stage and publish a release (maintainers only; Windows builds are made on a Windows machine, see [docs/windows-release.md](./docs/windows-release.md)):

```bash
bun run release:preflight
bun run release -- 0.1.5 "Release notes"
bun run release:publish -- 0.1.5            # dry run
bun run release:publish -- 0.1.5 --confirm  # upload to R2
```

The release script refuses ad-hoc signing, verifies the Apple signature and stapled notarization ticket, verifies the archived updater app, and stages artifacts under `release/<version>/`. Publishing uploads immutable artifacts to the existing `ornata` R2 bucket and writes the stable `latest.json` pointer last.

See [AGENTS.md](./AGENTS.md) for architecture details, or [CONTRIBUTING.md](./CONTRIBUTING.md) to send a PR.

---

## Data & Privacy

- Notes are stored locally as user-owned files
- No accounts, and nothing from your notes is ever uploaded
- Anonymous usage statistics, once a day: how often features and agent tools were used and which settings are chosen — no note text, titles or paths. Off in Settings › General, or with `DO_NOT_TRACK=1`
- Automatic updates use the signed release feed at
  `download.ornata.app/products/ornata-markd/channels/stable/latest.json`
- Export your notes anytime — they're already just files

---

## Status

Ornata is under active development.
Sync, encryption, and publishing may be added later — without compromising local-first performance.

## Contributing

Bug reports, ideas and pull requests are welcome. Read [CONTRIBUTING.md](./CONTRIBUTING.md) first, and please follow the [code of conduct](./CODE_OF_CONDUCT.md). Questions and half-formed ideas fit better in [Discussions](https://github.com/08820048/ornata/discussions); security problems go through [SECURITY.md](./SECURITY.md), not public issues.

## License

[MIT](./LICENSE). The Ornata name, icon and mascot are not covered by it; see [TRADEMARKS.md](./TRADEMARKS.md).

Ornata is based on [Markd](https://github.com/starc007/markd) by Saurabh. The original
copyright notice and MIT license are preserved in [LICENSE](./LICENSE). Code and fonts
from other projects are listed in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

---

**Ornata**
_Write at the speed of thought._
