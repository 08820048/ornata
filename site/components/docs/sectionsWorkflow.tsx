import { Code, H3, Kbd, Li, Note, P, Pre, Table, Ul, type DocSection } from "./Prose";

export const WORKFLOW: DocSection[] = [
  {
    id: "panes",
    title: "Tabs and split view",
    lead: "Keep several notes open, or read two side by side.",
    body: (
      <>
        <P>
          Every open note is a tab. <Kbd>⌘W</Kbd> closes the current one; a tab&apos;s menu has bulk close options. Your
          open tabs come back when you restart.
        </P>
        <H3>Split view</H3>
        <Ul>
          <Li>
            Open a note <strong className="font-medium text-foreground">to the side</strong> from the command palette
            with <Kbd>⌘↵</Kbd>, from a tab&apos;s or a file&apos;s menu, or by <Kbd>⌘</Kbd>-clicking a link. You can have
            up to four panes, depending on the window width.
          </Li>
          <Li>
            Each pane has its own header — its own back and forward arrows, breadcrumb, and actions. The pane menu
            (the columns icon) splits, swaps with the next pane, and lists the open panes.
          </Li>
          <Li>
            Drag a divider to resize. Adding or closing a pane shares the width evenly again.
          </Li>
          <Li>
            <Kbd>⌘1</Kbd>–<Kbd>⌘4</Kbd> jump to a pane, <Kbd>⌘.</Kbd> moves to the next, and <Kbd>⌘⇧\</Kbd> splits the
            current one.
          </Li>
          <Li>
            The layout, the widths, and each pane&apos;s trail come back after a restart.
          </Li>
        </Ul>
        <H3>Back and forward</H3>
        <P>
          <Kbd>⌘[</Kbd> and <Kbd>⌘]</Kbd> step back and forward through the notes a pane has shown. Each pane keeps its
          own trail, so the arrows only move the pane they sit in, and a step that would land on a note already open in
          another pane skips past it.
        </P>
      </>
    ),
  },
  {
    id: "find",
    title: "Finding things",
    lead: "Search, jump, and keep favourites close.",
    body: (
      <>
        <Ul>
          <Li>
            <Kbd>⌘K</Kbd> searches titles and content together. Title matches come first, and titles match from
            shorthand: <Code>prjroad</Code> finds &ldquo;project roadmap&rdquo;. Choosing a content match scrolls to it. With no
            search typed, the palette lists your recent notes and every action.
          </Li>
          <Li>
            <Kbd>⌘⇧K</Kbd> (or Search all notes in the sidebar) lists every line that matches, note by note, with the words
            marked. A note must contain every word, in any order; put a phrase in quotes. Narrow it to a folder or a tag;
            with no words, those two list the notes they keep. Click a line, or use ↑ ↓ and Enter, to open the note
            there; the results stay in the sidebar for the next one.
          </Li>
          <Li>
            Filters start with <Code>$</Code> (type one and the panel lists them): <Code>$updated:7d</Code> (or{" "}
            <Code>today</Code>, or <Code>&gt;30d</Code> for untouched longer than that), <Code>$task</Code> for open task
            lines only (<Code>$task:done</Code> for done ones) and <Code>$words:&gt;500</Code> (or <Code>&lt;100</Code>,{" "}
            <Code>100..500</Code>). They combine with words: <Code>$task !urgent</Code> is every urgent open task in every
            project. The bookmark next to the field keeps a search; kept searches are listed while the field is empty.
          </Li>
          <Li>
            The sidebar can be sorted by name or by modified time (the button on the Notes header). Pin a note from its
            context menu to keep it at the top.
          </Li>
          <Li>
            The bar along the bottom shows the shortcuts that matter for what you are looking at. Hide it from the
            palette (Show or hide shortcut bar).
          </Li>
        </Ul>
      </>
    ),
  },
  {
    id: "daily",
    title: "Daily notes, tasks, templates",
    lead: "Write it down, then come back to it.",
    body: (
      <>
        <Ul>
          <Li>
            <Kbd>⌘J</Kbd> opens today&apos;s note, <Code>journal/2026-10-18.md</Code> for example, creating it if needed. To
            start each day from a template, save one named <Code>daily</Code> (see below).
          </Li>
          <Li>
            <strong className="font-medium text-foreground">Tasks:</strong> any <Code>- [ ]</Code> line (or{" "}
            <Code>*</Code> and a space) is a task. Tasks in the sidebar opens the Tasks tab, with every task in the
            vault (see below).
          </Li>
          <Li>
            <strong className="font-medium text-foreground">Templates:</strong> from the palette, save a note as a
            template, start a new note from one, or open the templates folder (<Code>.ornata/templates</Code>).
          </Li>
        </Ul>
      </>
    ),
  },
  {
    id: "projects",
    title: "Tasks and projects",
    lead: "The tasks in your notes, on a board.",
    body: (
      <>
        <Ul>
          <Li>
            <strong className="font-medium text-foreground">The Tasks tab</strong> (Tasks in the sidebar, or <Kbd>⌘K</Kbd> → Tasks) lists every task
            line in your notes, grouped by note, or shows them on a board. Nothing is stored anywhere but your Markdown.
          </Li>
          <Li>
            <strong className="font-medium text-foreground">Projects:</strong> right-click a folder and choose Set as project to see its tasks on their own.
            It gets a small board icon in the sidebar that opens them; the title at the top of the Tasks tab switches
            between All notes and each project.
          </Li>
          <Li>
            <strong className="font-medium text-foreground">Statuses:</strong> <Code>[ ]</Code> todo, <Code>[/]</Code> in
            progress, <Code>[x]</Code> done, <Code>[-]</Code> canceled. Type <Code>[/]</Code> or <Code>[-]</Code> and a
            space at the start of a line, or use the slash menu.
          </Li>
          <Li>
            <strong className="font-medium text-foreground">Details on the line:</strong> <Code>#tag</Code>,{" "}
            <Code>!urgent</Code> / <Code>!high</Code> / <Code>!medium</Code> / <Code>!low</Code>, <Code>@2026-11-10</Code>.
            Ornata also stamps when a task was created, finished or canceled. Indented bullets under a task are its notes.
          </Li>
          <Li>
            <strong className="font-medium text-foreground">The board:</strong> drag a card to change its status, click a
            status to cycle it, right-click a card or row for any status or priority, and, in a project, use + on a column
            to add a task straight into it (it goes into the project&apos;s <Code>Tasks.md</Code>). Drop a card onto
            another card in the same column and note to reorder: its line moves in the file. Click a task to open its
            note at that line.
          </Li>
          <Li>
            <strong className="font-medium text-foreground">Side panel:</strong> press <Kbd>Space</Kbd> (or the panel button that shows when you point at
            a task) and the part of the note around the task slides in on the right, as Markdown you can edit; it saves
            as you pause. If the note changed meanwhile — you in the editor, an agent — it says so and offers to reload
            instead of overwriting. A task with tasks nested under it shows how many of them are done.
          </Li>
          <Li>
            <strong className="font-medium text-foreground">Keyboard:</strong> <Kbd>J</Kbd> / <Kbd>K</Kbd> move, <Kbd>H</Kbd> / <Kbd>L</Kbd> change column
            on the board, <Kbd>↵</Kbd> opens the note, <Kbd>Space</Kbd> shows the side panel, <Kbd>X</Kbd> steps the
            status, <Kbd>1</Kbd>–<Kbd>4</Kbd> set the priority (<Kbd>0</Kbd> clears it), <Kbd>C</Kbd> adds a task,{" "}
            <Kbd>Esc</Kbd> closes the panel. The bar at the bottom lists them.
          </Li>
          <Li>
            <strong className="font-medium text-foreground">Typing details:</strong> in a task line, <Code>!h</Code> offers <Code>!high</Code> and{" "}
            <Code>@tom</Code>, <Code>@fri</Code>, <Code>@+3</Code> or <Code>@12-25</Code> offer the date; press{" "}
            <Kbd>Tab</Kbd> to take it. The line keeps the plain form (<Code>@2026-12-04</Code>).
          </Li>
          <Li>
            <strong className="font-medium text-foreground">Capture:</strong> select text in any note and choose Create task, or right-click a task and
            choose Give it its own page to make it a note in the project&apos;s <Code>issues/</Code> folder.
          </Li>
          <Li>
            <strong className="font-medium text-foreground">Agents:</strong> with read &amp; write access, an agent can list
            projects and tasks, ask for the next one, claim one, change status or priority, add decision notes and add
            tasks (its tools call them issues). A claimed task shows the agent&apos;s own logo; when the agent marks it done, the card keeps a badge
            saying who finished it — click it to see what the agent changed in your notes while it worked on the task.
            A claim whose agent has gone (no longer connected, the note untouched for an hour) fades and says
            Unattended; click it to put the task back in To do.
          </Li>
        </Ul>
      </>
    ),
  },
  {
    id: "history",
    title: "History and clean-up",
    lead: "Undo further back than ⌘Z.",
    body: (
      <>
        <Ul>
          <Li>
            Ornata keeps snapshots of each note as it changes. The clock at the bottom right opens the note&apos;s
            history: pick a snapshot to compare it with the current text, and restore it if you want it back.
          </Li>
          <Li>
            Over time pasted images can end up unused. <Kbd>⌘K</Kbd> → Clean up images lists the ones no note refers to
            and moves them to the Trash, where you can still get them back.
          </Li>
        </Ul>
      </>
    ),
  },
  {
    id: "export",
    title: "Exporting",
    lead: "Your notes are already Markdown. For everything else:",
    body: (
      <>
        <P>The ··· menu at the top right of a note has:</P>
        <Ul>
          <Li>
            <strong className="font-medium text-foreground">PDF</strong> — with a bookmark outline built from the
            headings. Choose the paper size (A4, Letter, A5) and margins in Settings → Export. When it is done, Show in
            Finder (File Explorer on Windows) takes you to the file.
          </Li>
          <Li>
            <strong className="font-medium text-foreground">HTML</strong> — a standalone page.
          </Li>
          <Li>
            <strong className="font-medium text-foreground">Markdown</strong>, <strong className="font-medium text-foreground">Copy as rich text</strong>, and{" "}
            <strong className="font-medium text-foreground">Copy Markdown</strong>.
          </Li>
        </Ul>
      </>
    ),
  },
  {
    id: "agents",
    title: "Other agents: MCP and the command line",
    lead: "Let Claude Code, Codex, Cursor, or a script work on your notes.",
    body: (
      <>
        <P>
          Ornata speaks <strong className="font-medium text-foreground">MCP</strong>, the open standard AI agents use to
          reach tools. An agent can search and read your notes, see backlinks and open tasks, and — only if you allow it
          — create, edit, append, tick tasks, work project issues, rename, move, and delete.
        </P>
        <H3>Connect an agent</H3>
        <Ul>
          <Li>
            Click the plug in the status bar (or <Kbd>⌘K</Kbd> → MCP settings). It is green while the server is on or an
            agent is connected.
          </Li>
          <Li>
            Press <strong className="font-medium text-foreground">Connect</strong> to start the server on your computer. Pick
            your agent&apos;s tab and copy its line, for example:
            <Pre>{`claude mcp add ornata --transport http http://127.0.0.1:13200/mcp \\
  --header "Authorization: Bearer <your token>"`}</Pre>
          </Li>
          <Li>
            Claude Code, Gemini CLI, Cursor, and VS Code connect to the server, so Ornata must be open. Codex and
            Claude Desktop start Ornata themselves over stdio, which works with Ornata closed. Any other MCP client can
            use the URL and the header on the <em>Other</em> tab.
          </Li>
        </Ul>
        <H3>See what it did</H3>
        <Ul>
          <Li>
            While an agent works, a line beside the plug says what it is doing, in its own words (agents are asked to
            say it with <Code>set_status</Code>) or, when it hasn&apos;t said, its last move in italics —{" "}
            <em>claude-code edited Weekly</em>. Click it to go to that note. A note an agent is reading or changing carries
            its logo in the sidebar, on its tab and above the note; turn on Follow agents (in the activity window, or{" "}
            <Kbd>⌘K</Kbd>) and each note it edits opens as it edits it. Notes an agent changed that you haven&apos;t
            opened since get a dot in the sidebar, and the activity window lists them first, under For your review. The list icon next to it, or{" "}
            <Kbd>⌘K</Kbd> → Agent activity, shows everything agents did in this vault, by day and by stretch of work, with
            how long each took: reads, edits, claims, moves, and calls that were refused. An edit opens as a diff.
          </Li>
          <Li>
            When an agent changes the note you have open, the blocks it changed get a faint bar in the margin and its logo;
            click the logo to compare before and after. In the note&apos;s history, versions that hold an agent&apos;s
            changes carry its logo. If you were typing in that note, both changes are kept; if you
            both changed the same lines, your text stays and the agent&apos;s version is in the note&apos;s history.
          </Li>
          <Li>
            The record is <Code>.ornata/agent-log.jsonl</Code> in your vault: tool names, notes, times and what agents
            said they were doing — never what an agent read or searched for. It stays on your computer.
          </Li>
        </Ul>
        <H3>What an agent may do</H3>
        <P>You choose, per vault, in MCP Settings (or Settings → Agents):</P>
        <Table
          head={["Level", "Agents can"]}
          rows={[
            ["Off", "Nothing."],
            ["Read only (default)", "List, read, and search notes; see backlinks, open tasks, and daily notes."],
            ["Read & write", "Also create, update, and append to notes, add to daily notes, tick tasks, claim and update project issues. Every edit keeps the old text in the note's history."],
            ["Full access", "Also rename, move, and delete. Deleted notes go to the Trash."],
          ]}
        />
        <P>
          The level is set in Ornata only, and an agent&apos;s own launch options can only lower it. Agents see only notes
          that really live in the vault — a symlink pointing elsewhere is ignored. Every request to the local server
          carries an access token; <em>Regenerate</em> makes a new one if it ever leaks (agents set up with the old one then
          need the new line).
        </P>
        <Note>
          An agent that can also run shell commands can edit any file you can, including Ornata&apos;s settings. The
          access level is a boundary for agents that work through these tools — give shell-capable agents only the trust
          you would give a person at your keyboard.
        </Note>
        <H3>The command line</H3>
        <P>
          Install the <Code>ornata</Code> command from the MCP panel (it links to <Code>~/.local/bin</Code>). The same
          levels apply.
        </P>
        <Pre>{`ornata search "roadmap"
ornata read projects/roadmap.md
ornata outline projects/roadmap.md     # headings, then one section:
ornata section projects/roadmap.md Next
ornata tasks
echo "ship it" | ornata journal add     # append to today's note
ornata help`}</Pre>
        <H3>Links into Ornata</H3>
        <P>
          Other apps — Raycast, Alfred, a browser bookmark — can send you to a place in the vault with an{" "}
          <Code>ornata://</Code> link. They only navigate; nothing is written.
        </P>
        <Pre>{`ornata://open?note=projects/roadmap.md&line=12     # a note, at a line
ornata://open?note=projects/roadmap.md&heading=Next # or at a heading
ornata://open?folder=projects                       # a folder in the library
ornata://search?q=roadmap                           # the palette, with a search`}</Pre>
        <P>
          Agents use the same to show you what they changed: <Code>open_in_app</Code> over MCP, or{" "}
          <Code>ornata open projects/roadmap.md --line 11</Code>.
        </P>
        <H3>Working on your notes safely</H3>
        <P>
          A read hands the agent the note&apos;s revision, and a write that passes it back is refused if the note changed
          in the meantime — say, while you were typing in it — so the agent reads it again instead of overwriting you.
          Long notes can be read and edited one section at a time, and a write can be tried as a dry run that only
          returns the diff.
        </P>
        <P>
          For agents that use skills (Claude Code, Codex and others), the Ornata skill teaches these habits — read first,
          add rather than rewrite, show big changes before making them, say what changed:
        </P>
        <Pre>{`npx skills add 08820048/ornata`}</Pre>
      </>
    ),
  },
];
