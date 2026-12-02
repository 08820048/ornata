import { track } from "@/lib/usage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { IconChevronDown, IconCircleOff, IconClipboardCopy, IconFileText, IconFileArrowRight, IconFolder, IconFolderPlus, IconLayoutKanban, IconList, IconNotes, IconPlus } from "@tabler/icons-react";
import { openNoteAt } from "@/components/editor/NoteBacklinks";
import { ContextMenu, type MenuPosition } from "@/components/ui/ContextMenu";
import { Tooltip } from "@/components/ui/Tooltip";
import { parseInline } from "@/lib/inlineMarkdown";
import { ipc } from "@/lib/ipc";
import { agentBrief, issuePage } from "@/lib/agentBrief";
import { isPromoted, promoteIssue } from "@/lib/promoteIssue";
import { stepCursor, type NavMove } from "@/lib/issueNav";
import { columnIssues } from "@/lib/issueOrder";
import { issueKey, staleClaims } from "@/lib/staleClaims";
import { subtaskProgress } from "@/lib/subtasks";
import { flattenNotes } from "@/lib/tree";
import { NOTES_CHANGED, notifyNotesChanged } from "@/lib/vaultEvents";
import type { Issue, IssuePriority, IssueStatus, ProjectSummary, TreeNode } from "@/lib/types";
import { cx } from "@/lib/utils";
import { useT } from "@/stores/locale";
import { ALL_NOTES, useProjects } from "@/stores/projects";
import { useVault } from "@/stores/vault";
import { AgentChanges } from "./AgentChanges";
import { BoardView, NewCard } from "./BoardView";
import { IssuePeek, type PeekTarget } from "./IssuePeek";
import { ClaimBadge, DoneBadge, PRIORITIES, PRIORITY_ICONS, PriorityIcon, STATUSES, STATUS_ICONS, IssueCursor, IssueMeta, SubtaskProgress, StampLabel, StatusIcon, createCursorStore, nextStatus, issueOwnPage, openIssue, PeekButton, useIsCursor, useStale } from "./issueIcons";

type Filter = "open" | "all";

interface NoteGroup {
  rel: string;
  issues: Issue[];
}

const isOpen = (issue: Issue) => issue.status === "todo" || issue.status === "doing";

/** Notes in path order, each with its issues in document order. */
function groupIssues(issues: Issue[], filter: Filter): NoteGroup[] {
  const groups: NoteGroup[] = [];
  for (const issue of issues) {
    let group = groups[groups.length - 1];
    if (group?.rel !== issue.rel) groups.push((group = { rel: issue.rel, issues: [] }));
    group.issues.push(issue);
  }
  if (filter === "all") return groups;
  return groups
    .map((g) => ({ ...g, issues: g.issues.filter(isOpen) }))
    .filter((g) => g.issues.length > 0);
}

/** The project a note belongs to: the innermost marked folder holding it. */
function projectOf(projects: ProjectSummary[], rel: string): ProjectSummary | null {
  let best: ProjectSummary | null = null;
  for (const project of projects) {
    if (rel.startsWith(`${project.rel}/`) && (!best || project.rel.length > best.rel.length)) best = project;
  }
  return best;
}

/**
 * The tasks tab: every task line of the notes in scope — the whole vault, or
 * one project's folder — grouped by note in document order, or as a board of
 * status columns. It is a view over the markdown — a status or priority
 * change rewrites that one line. New tasks need a project (they go into its
 * `Tasks.md`), so "All notes" has no "+".
 */
export function ProjectsView({ active }: { active: boolean }) {
  const t = useT();
  const selected = useProjects((s) => s.selected);
  const projects = useProjects((s) => s.projects);
  const project = projects.find((p) => p.rel === selected) ?? null;
  const scopeName = selected === ALL_NOTES ? t("tasks.allNotes") : (project?.name ?? selected.split("/").pop() ?? "");
  const [scopeMenu, setScopeMenu] = useState<{ at: MenuPosition; adding: boolean } | null>(null);
  const vaultVersion = useVault((s) => s.vaultVersion);
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<Filter>("open");
  const [mode, setMode] = useState<"list" | "board">(() =>
    localStorage.getItem("ornata.projects.mode") === "board" ? "board" : "list",
  );
  const pickMode = (next: "list" | "board") => {
    if (next === "board" && mode !== "board") track("board_view");
    setMode(next);
    localStorage.setItem("ornata.projects.mode", next);
  };
  const [nonce, setNonce] = useState(0);
  const [menu, setMenu] = useState<{ issue: Issue; at: MenuPosition } | null>(null);

  // Notes may have changed on disk (agents, other editors) while we were away.
  useEffect(() => {
    const bump = () => setNonce((n) => n + 1);
    window.addEventListener(NOTES_CHANGED, bump);
    return () => window.removeEventListener(NOTES_CHANGED, bump);
  }, []);

  useEffect(() => setIssues(null), [selected]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    (selected === ALL_NOTES ? ipc.vaultIssues() : ipc.projectIssues(selected))
      .then((list) => {
        if (cancelled) return;
        setIssues(list);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [active, selected, vaultVersion, nonce]);


  const groups = useMemo(() => groupIssues(issues ?? [], filter), [issues, filter]);
  const counted = (issues ?? []).filter((i) => i.status !== "canceled");
  const done = counted.filter((i) => i.status === "done").length;

  const setStatus = async (issue: Issue, status: IssueStatus) => {
    if (issue.status === status) return;
    const same = (i: Issue) => i.rel === issue.rel && i.line === issue.line;
    setIssues((list) => list?.map((i) => (same(i) ? { ...i, status } : i)) ?? list);
    try {
      await ipc.setIssueStatus(issue.rel, issue.line, issue.text, status);
      track("issue_status");
      notifyNotesChanged();
      void useProjects.getState().load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      setNonce((n) => n + 1);
    }
  };

  const moveIssue = async (issue: Issue, target: Issue, after: boolean) => {
    try {
      await ipc.moveIssue(issue.rel, issue.line, issue.text, target.line, target.text, after);
      track("issue_move");
      notifyNotesChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
    setNonce((n) => n + 1);
  };

  const promote = async (issue: Issue) => {
    const home = selected || projectOf(projects, issue.rel)?.rel;
    if (!home) return;
    try {
      const rel = await promoteIssue(home, issue, t("projects.source"));
      track("issue_promote");
      notifyNotesChanged();
      setNonce((n) => n + 1);
      void useProjects.getState().load();
      openNoteAt(rel, rel);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      setNonce((n) => n + 1);
    }
  };

  const addIssue = async (status: IssueStatus, text: string) => {
    if (!selected) return false;
    try {
      await ipc.addIssue(selected, text, status);
      track("issue_add");
      notifyNotesChanged();
      setNonce((n) => n + 1);
      void useProjects.getState().load();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      return false;
    }
  };

  const setPriority = async (issue: Issue, priority: IssuePriority | null) => {
    if (issue.priority === priority) return;
    try {
      await ipc.setIssuePriority(issue.rel, issue.line, issue.text, priority);
      track("issue_priority");
      notifyNotesChanged();
      setNonce((n) => n + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      setNonce((n) => n + 1);
    }
  };

  const copyBrief = async (issue: Issue) => {
    try {
      const page = issuePage(issue);
      // Backlinks are context, not the point: without them the brief is still worth copying.
      const backlinks = page ? await ipc.noteBacklinks(page).catch(() => []) : [];
      await navigator.clipboard.writeText(
        agentBrief((project ?? projectOf(projects, issue.rel))?.name ?? "", issue, backlinks),
      );
      track("issue_brief");
      toast.success(t("projects.briefCopied"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  // Who is connected is only asked while a claimed task is in progress, and
  // again each minute, since a claim goes stale by the clock too.
  const claimed = !!issues?.some((i) => i.status === "doing" && i.agent);
  const [online, setOnline] = useState<{ names: Set<string>; at: number } | null>(null);
  useEffect(() => {
    if (!active || !claimed) return;
    let off = false;
    const check = () =>
      ipc
        .agentsOnline()
        .then((names) => !off && setOnline({ names: new Set(names), at: Date.now() }))
        .catch(() => undefined);
    void check();
    const timer = window.setInterval(check, 60_000);
    return () => {
      off = true;
      window.clearInterval(timer);
    };
  }, [active, claimed, nonce]);
  const tree = useVault((s) => s.tree);
  const stale = useMemo(() => {
    if (!claimed || !online || !issues) return new Set<string>();
    const modified = new Map(flattenNotes(tree).map((n) => [n.rel, n.modifiedMs]));
    return staleClaims(issues, online.names, (rel) => modified.get(rel), online.at);
  }, [claimed, online, issues, tree]);
  const progress = useMemo(() => subtaskProgress(issues ?? []), [issues]);
  const [cursor] = useState(createCursorStore);
  const [changesFor, setChangesFor] = useState<Issue | null>(null);
  // The side panel: the task's section, or its own page's top.
  const [peeked, setPeeked] = useState<{ key: string; target: PeekTarget; issue: Issue } | null>(null);
  const peekIssue = useCallback((issue: Issue | null) => {
    if (!issue) return setPeeked(null);
    const page = issueOwnPage(issue);
    const key = issueKey(issue);
    cursor.set(key);
    setPeeked((open) =>
      open?.key === key ? open : { key, issue, target: page ? { rel: page, line: 0 } : { rel: issue.rel, line: issue.line } },
    );
  }, [cursor]);
  useEffect(() => setPeeked(null), [selected]);
  // While it is open it follows the keyboard cursor, a beat behind so
  // holding j doesn't read every note on the way.
  const peekOpen = peeked !== null;
  useEffect(() => {
    if (!peekOpen) return;
    let timer: number | null = null;
    const unsubscribe = cursor.subscribe(() => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const issue = keys.current.issues?.find((i) => issueKey(i) === cursor.get());
        if (issue) peekIssue(issue);
      }, 120);
    });
    return () => {
      unsubscribe();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [peekOpen, cursor, peekIssue]);
  const meta = useMemo(
    () => ({
      stale,
      progress,
      release: (issue: Issue) => void setStatus(issue, "todo"),
      showChanges: setChangesFor,
      peek: (issue: Issue) => peekIssue(issue),
    }),
    // setStatus only reads state through setters and the issue it is given.
    [stale, progress, peekIssue],
  );

  // Keyboard: j/k (↓/↑) move, h/l (←/→) change column on the board, Enter
  // opens the note (as a click does), Space shows the side panel (as in
  // Finder's Quick Look), x steps the status, 1–4 set the priority and 0
  // clears it, c adds a task, Esc lets go. Only while this tab shows and nothing that
  // takes text has focus.
  const [boardAdding, setBoardAdding] = useState<IssueStatus | null>(null);
  useEffect(() => cursor.set(null), [cursor, selected, mode]);
  const columns = useMemo(
    () =>
      mode === "board"
        ? STATUSES.map((status) => columnIssues(issues ?? [], status).map(issueKey))
        : [groups.flatMap((g) => g.issues.map(issueKey))],
    [mode, issues, groups],
  );
  const canAdd = selected !== ALL_NOTES;
  const keys = useRef({ columns, issues, setStatus, setPriority, menu, peeked, peekIssue, canAdd });
  keys.current = { columns, issues, setStatus, setPriority, menu, peeked, peekIssue, canAdd };
  useEffect(() => {
    if (!active) return;
    const scrollTo = (key: string | null) => {
      if (!key) return;
      document.querySelector(`[data-issue-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "nearest" });
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing || event.defaultPrevented) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const { columns, issues, setStatus, setPriority, menu } = keys.current;
      if (menu || document.querySelector("[role=dialog]")) return;
      const moves: Record<string, NavMove> = {
        j: "down", ArrowDown: "down", k: "up", ArrowUp: "up",
        h: "left", ArrowLeft: "left", l: "right", ArrowRight: "right",
      };
      const move = moves[event.key];
      if (move) {
        if ((move === "left" || move === "right") && columns.length === 1) return;
        event.preventDefault();
        const next = stepCursor(columns, cursor.get(), move);
        cursor.set(next);
        scrollTo(next);
        return;
      }
      if (event.key === "Escape") {
        if (keys.current.peeked) {
          event.preventDefault();
          keys.current.peekIssue(null);
          return;
        }
        if (cursor.get()) {
          event.preventDefault();
          cursor.set(null);
        }
        return;
      }
      if (event.key === "c") {
        if (!keys.current.canAdd) return;
        event.preventDefault();
        const current = issues?.find((i) => issueKey(i) === cursor.get());
        if (keys.current.columns.length > 1) setBoardAdding(current?.status ?? "todo");
        else setAdding(true);
        return;
      }
      const issue = issues?.find((i) => issueKey(i) === cursor.get());
      if (!issue) return;
      if (event.key === "x") {
        event.preventDefault();
        void setStatus(issue, nextStatus(issue.status));
      } else if (event.key === " ") {
        event.preventDefault();
        keys.current.peekIssue(keys.current.peeked?.key === issueKey(issue) ? null : issue);
      } else if (event.key === "Enter") {
        event.preventDefault();
        openIssue(issue);
      } else if (/^[0-4]$/.test(event.key)) {
        event.preventDefault();
        void setPriority(issue, event.key === "0" ? null : PRIORITIES[Number(event.key) - 1]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, cursor]);

  return (
    <IssueCursor.Provider value={cursor}>
    <IssueMeta.Provider value={meta}>
      <div className="absolute inset-0">
        {/* With the side panel open the page keeps clear of it (one reflow, not an animated width). */}
        <div className={cx("absolute inset-0 overflow-y-auto", peeked && "pr-[min(440px,48%)]")}>
          <div className={cx("mx-auto w-full px-8 pb-16 pt-10", mode === "board" ? "max-w-[1180px]" : "max-w-[760px]")}>
            <header className="mb-6">
              <button
                type="button"
                aria-haspopup="menu"
                title={t("tasks.scope")}
                onClick={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  setScopeMenu({ at: { x: rect.left, y: rect.bottom + 4 }, adding: false });
                }}
                className="press -ml-1.5 flex max-w-full items-center gap-1.5 rounded-md px-1.5 transition-colors duration-100 hover:bg-hover"
              >
                <h1 className="note-title truncate text-[26px] font-[680] leading-[1.14] tracking-[-0.025em] text-ink">
                  {scopeName}
                </h1>
                <IconChevronDown size={18} stroke={2} className="shrink-0 text-faint" />
              </button>
              <div className="mt-3 flex items-center gap-3">
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-sunken">
                  <div
                    className="h-full rounded-full bg-ink/70 transition-[width] duration-150 ease-out"
                    style={{ width: `${counted.length ? (done / counted.length) * 100 : 0}%` }}
                  />
                </div>
                <span className="shrink-0 text-[12px] tabular-nums text-muted">
                  {t("projects.progress", { done, total: counted.length })}
                </span>
                <div className="flex shrink-0 rounded-md bg-sunken p-0.5">
                  {(["list", "board"] as const).map((value) => {
                    const Icon = value === "list" ? IconList : IconLayoutKanban;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={mode === value}
                        aria-label={t(value === "list" ? "projects.viewList" : "projects.viewBoard")}
                        title={t(value === "list" ? "projects.viewList" : "projects.viewBoard")}
                        onClick={() => pickMode(value)}
                        className={cx(
                          "grid h-5 w-7 place-items-center rounded-[5px] transition-colors duration-100",
                          mode === value ? "bg-bg text-ink shadow-sm" : "text-muted hover:text-ink",
                        )}
                      >
                        <Icon size={13} stroke={1.75} />
                      </button>
                    );
                  })}
                </div>
                {mode === "list" && (
                <div className="flex shrink-0 rounded-md bg-sunken p-0.5">
                  {(["open", "all"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={filter === value}
                      onClick={() => setFilter(value)}
                      className={cx(
                        "rounded-[5px] px-2.5 py-0.5 text-[12px] transition-colors duration-100",
                        filter === value ? "bg-bg text-ink shadow-sm" : "text-muted hover:text-ink",
                      )}
                    >
                      {t(value === "open" ? "projects.filterOpen" : "projects.filterAll")}
                    </button>
                  ))}
                </div>
                )}
              </div>
            </header>

            {mode === "list" && !failed && canAdd && (
              <div className="mb-6">
                {adding ? (
                  <NewCard onSubmit={(text) => addIssue("todo", text)} onClose={() => setAdding(false)} />
                ) : (
                  <button
                    type="button"
                    onClick={() => setAdding(true)}
                    className="press flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[12.5px] text-faint transition-colors duration-100 hover:bg-hover hover:text-ink"
                  >
                    <IconPlus size={14} stroke={1.75} />
                    {t("projects.addTask")}
                  </button>
                )}
              </div>
            )}
            {failed && <p className="py-8 text-center text-[13px] text-faint">{t("projects.loadFailed")}</p>}
            {mode === "list" && !failed && issues?.length === 0 && (
              <Empty text={t(canAdd ? "projects.noIssues" : "tasks.none")} hint={t("projects.syntax")} />
            )}
            {!failed && issues && mode === "board" && (
              <BoardView issues={issues} onStatus={setStatus} onMove={moveIssue} onAdd={canAdd ? addIssue : undefined} onMenu={(issue, at) => setMenu({ issue, at })} adding={boardAdding} onAdding={setBoardAdding} />
            )}
            {mode === "list" && !failed && issues && issues.length > 0 && groups.length === 0 && (
              <Empty text={t("projects.allDone")} />
            )}

            {mode === "list" && groups.map((group) => (
              <section key={group.rel} className="mb-8">
                <button
                  type="button"
                  onClick={() => openNoteAt(group.rel, group.rel)}
                  className="mb-2 flex items-center gap-1.5 text-[11.5px] font-medium text-faint transition-colors duration-100 hover:text-ink"
                >
                  <IconFileText size={12} stroke={2} className="shrink-0" />
                  <span className="truncate">{group.rel.replace(/\.md$/i, "")}</span>
                </button>
                <ul>
                  {group.issues.map((issue) => (
                    <IssueRow
                      key={`${issue.rel}:${issue.line}`}
                      issue={issue}
                      onStatus={setStatus}
                      onMenu={(issue, at) => setMenu({ issue, at })}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
        <AnimatePresence>
          {peeked && (
            <IssuePeek
              key="peek"
              target={peeked.target}
              onClose={() => setPeeked(null)}
              onOpen={() => openIssue(peeked.issue)}
            />
          )}
        </AnimatePresence>
        {menu && (
          <ContextMenu
            position={menu.at}
            onClose={() => setMenu(null)}
            items={[
              ...STATUSES.map((status) => ({
                label: t(`projects.status.${status}`),
                icon: STATUS_ICONS[status],
                onSelect: () => void setStatus(menu.issue, status),
              })),
              ...PRIORITIES.map((priority) => ({
                label: t(`projects.priority.${priority}`),
                icon: PRIORITY_ICONS[priority],
                onSelect: () => void setPriority(menu.issue, priority),
              })),
              { label: t("projects.priority.none"), icon: IconCircleOff, onSelect: () => void setPriority(menu.issue, null) },
              { label: t("projects.copyBrief"), icon: IconClipboardCopy, onSelect: () => void copyBrief(menu.issue) },
              ...(isPromoted(menu.issue) || !(selected || projectOf(projects, menu.issue.rel))
                ? []
                : [{ label: t("projects.promote"), icon: IconFileArrowRight, onSelect: () => void promote(menu.issue) }]),
            ]}
          />
        )}
        {scopeMenu && (
          <ContextMenu
            position={scopeMenu.at}
            onClose={() => setScopeMenu(null)}
            items={scopeMenu.adding ? folderItems(useVault.getState().tree, projects, t("projects.noFolders")) : [
              { label: t("tasks.allNotes"), icon: IconNotes, onSelect: () => useProjects.getState().open(ALL_NOTES) },
              ...projects.map((p) => ({
                label: `${p.name}  ${p.done}/${p.todo + p.doing + p.done}`,
                icon: IconLayoutKanban,
                onSelect: () => useProjects.getState().open(p.rel),
              })),
              {
                label: t("projects.add"),
                icon: IconFolderPlus,
                // A second menu in the same place: the folders that could be one.
                onSelect: () => setTimeout(() => setScopeMenu({ at: scopeMenu.at, adding: true }), 0),
              },
            ]}
          />
        )}
        {changesFor && <AgentChanges issue={changesFor} onClose={() => setChangesFor(null)} />}
      </div>
    </IssueMeta.Provider>
    </IssueCursor.Provider>
  );
}

function IssueRow({
  issue,
  onStatus,
  onMenu,
}: {
  issue: Issue;
  onStatus: (issue: Issue, status: IssueStatus) => void;
  onMenu: (issue: Issue, at: MenuPosition) => void;
}) {
  const t = useT();
  const stale = useStale(issue);
  const here = useIsCursor(issue);
  const closed = issue.status === "done" || issue.status === "canceled";
  const parts = parseInline(issue.title, issue.rel);
  const menuAt = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    onMenu(issue, { x: event.clientX, y: event.clientY });
  };

  return (
    <li
      data-issue-key={issueKey(issue)}
      className={cx(
        "group flex items-start gap-1 rounded-md transition-colors duration-100 hover:bg-hover",
        stale && "opacity-60",
        here && "issue-cursor",
      )}
      style={{ paddingLeft: issue.depth * 20 }}
      onContextMenu={menuAt}
    >
      <Tooltip label={t("projects.setStatus", { status: t(`projects.status.${issue.status}`) })}>
        <button
          type="button"
          aria-label={t("projects.setStatus", { status: t(`projects.status.${issue.status}`) })}
          onClick={() => onStatus(issue, nextStatus(issue.status))}
          onContextMenu={menuAt}
          className="press grid h-8 w-8 shrink-0 place-items-center rounded-md"
        >
          <StatusIcon status={issue.status} />
        </button>
      </Tooltip>
      <button
        type="button"
        onClick={() => openIssue(issue)}
        className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pr-2 text-left"
      >
        <span
          className={cx(
            "min-w-0 flex-1 truncate text-[13.5px] leading-5",
            closed ? "text-faint" : "text-ink",
            issue.status === "canceled" && "line-through",
          )}
        >
          {parts.map((part, index) =>
            part.kind === "link" ? (
              <span key={index} className={closed ? undefined : "text-accent"}>
                {part.text}
              </span>
            ) : (
              <span key={index}>{part.text}</span>
            ),
          )}
        </span>
        {issue.notes.length > 0 && (
          <span
            title={issue.notes.join("\n")}
            aria-label={t("projects.notes", { count: issue.notes.length })}
            className="flex shrink-0 items-center gap-0.5 text-[11.5px] tabular-nums text-faint"
          >
            <IconNotes size={13} stroke={1.75} />
            {issue.notes.length}
          </span>
        )}
        <SubtaskProgress issue={issue} />
        <ClaimBadge issue={issue} />
        <DoneBadge issue={issue} />
        {issue.tags.map((tag) => (
          <span key={tag} className="shrink-0 rounded bg-sunken px-1.5 text-[11px] leading-[18px] text-muted">
            #{tag}
          </span>
        ))}
        {issue.due && (
          <span
            className={cx(
              "shrink-0 text-[11.5px] tabular-nums",
              !closed && issue.due < today() ? "font-semibold text-ink" : "text-faint",
            )}
          >
            {issue.due.slice(5)}
          </span>
        )}
        <StampLabel issue={issue} />
        {issue.priority && <PriorityIcon priority={issue.priority} />}
      </button>
      <PeekButton issue={issue} className="mr-1 mt-1" />
    </li>
  );
}

function today() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Folders that could become a project, as menu items that make them one. */
function folderItems(tree: TreeNode[], projects: ProjectSummary[], none: string) {
  const out: { label: string; icon: typeof IconFolder; onSelect: () => void }[] = [];
  const walk = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      if (node.kind !== "folder") continue;
      if (!projects.some((p) => p.rel === node.rel)) {
        out.push({ label: node.rel, icon: IconFolder, onSelect: () => void useProjects.getState().mark(node.rel, true) });
      }
      walk(node.children ?? []);
    }
  };
  walk(tree);
  return out.length ? out : [{ label: none, onSelect: () => undefined }];
}

function Empty({ text, hint }: { text: string; hint?: string }) {
  return (
    <div className="py-10 text-center">
      <p className="text-[13px] text-faint">{text}</p>
      {hint && <p className="mt-2 font-mono text-[11.5px] text-faint">{hint}</p>}
    </div>
  );
}
