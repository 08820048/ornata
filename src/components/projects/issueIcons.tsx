import {
  IconLayoutSidebarRight,
  IconAlertSquareFilled,
  IconAntennaBars2,
  IconAntennaBars3,
  IconAntennaBars5,
  IconCalendarCheck,
  IconCalendarPlus,
  IconCalendarX,
  IconCircle,
  IconCircleCheckFilled,
  IconCircleHalf2,
  IconCircleX,
  IconSubtask,
  type Icon as TablerIcon,
} from "@tabler/icons-react";
import { createContext, useCallback, useContext, useSyncExternalStore } from "react";
import { openNoteAt } from "@/components/editor/NoteBacklinks";
import { hrefToRel } from "@/lib/noteLinks";
import { issueKey } from "@/lib/staleClaims";
import { shownStamp, stampDay, stampText } from "@/lib/stamps";
import type { Progress } from "@/lib/subtasks";
import { agentInitial, agentLogo, agentLogoArt } from "./agentLogos";
import type { Issue, IssuePriority, IssueStatus } from "@/lib/types";
import { cx } from "@/lib/utils";
import { useT } from "@/stores/locale";

export const STATUSES: IssueStatus[] = ["todo", "doing", "done", "canceled"];

export const STATUS_ICONS: Record<IssueStatus, TablerIcon> = {
  todo: IconCircle,
  doing: IconCircleHalf2,
  done: IconCircleCheckFilled,
  canceled: IconCircleX,
};

/** A click walks todo → in progress → done → todo; canceling is a menu choice. */
export function nextStatus(status: IssueStatus): IssueStatus {
  return status === "todo" ? "doing" : status === "doing" ? "done" : "todo";
}

export function StatusIcon({ status, size = 16 }: { status: IssueStatus; size?: number }) {
  const Icon = STATUS_ICONS[status];
  return (
    <Icon
      size={size}
      stroke={2}
      className={cx(
        "transition-colors duration-100",
        status === "done" && "text-todo",
        status === "doing" && "text-ink",
        status === "todo" && "text-faint group-hover:text-muted",
        status === "canceled" && "text-faint",
      )}
    />
  );
}

export const PRIORITIES: IssuePriority[] = ["urgent", "high", "medium", "low"];

export const PRIORITY_ICONS: Record<IssuePriority, TablerIcon> = {
  urgent: IconAlertSquareFilled,
  high: IconAntennaBars5,
  medium: IconAntennaBars3,
  low: IconAntennaBars2,
};

export function PriorityIcon({ priority }: { priority: IssuePriority }) {
  const t = useT();
  const Icon = PRIORITY_ICONS[priority];
  return (
    <span title={t(`projects.priority.${priority}`)} className="shrink-0">
      <Icon
        size={14}
        stroke={2}
        aria-label={t(`projects.priority.${priority}`)}
        className={priority === "urgent" || priority === "high" ? "text-ink" : "text-faint"}
      />
    </span>
  );
}

/** An agent's own logo, or a generic robot for one we do not know. */
export function AgentMark({ name, size = 12 }: { name: string; size?: number }) {
  const logo = agentLogo(name);
  if (!logo) {
    // An agent we have no logo for: its initial, so two of them still differ.
    return (
      <span
        aria-hidden="true"
        className="grid shrink-0 place-items-center rounded-[3px] border border-current font-semibold leading-none"
        style={{ width: size, height: size, fontSize: Math.max(7, Math.round(size * 0.62)) }}
      >
        {agentInitial(name)}
      </span>
    );
  }
  const { evenodd, svg } = agentLogoArt(logo);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      fillRule={evenodd ? "evenodd" : undefined}
      clipRule={evenodd ? "evenodd" : undefined}
      aria-hidden="true"
      className="shrink-0"
      // Static markup bundled with the app (agentLogoData.ts), never user input.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/** Shown on an issue an agent has claimed. */
export function AgentBadge({ name }: { name: string }) {
  const t = useT();
  return (
    <span
      title={t("projects.agentWorking", { name })}
      className="flex shrink-0 items-center gap-1 rounded bg-sunken px-1.5 text-[11px] leading-[18px] text-muted"
    >
      <AgentMark name={name} />
      {name}
    </span>
  );
}

/**
 * What the projects tab works out over all its issues: claims left behind by
 * their agent (`staleClaims`) and how to hand one back, and the progress of
 * each task's subtasks (`subtaskProgress`).
 */
export const IssueMeta = createContext<{
  stale: ReadonlySet<string>;
  release: (issue: Issue) => void;
  progress: ReadonlyMap<string, Progress>;
  /** Open what the agent that finished a task changed for it (`AgentChanges`). */
  showChanges: (issue: Issue) => void;
  /** Show the task's section in the side panel (`IssuePeek`). */
  peek: (issue: Issue) => void;
}>({
  peek: () => undefined,
  stale: new Set(),
  release: () => undefined,
  progress: new Map(),
  showChanges: () => undefined,
});

/**
 * The pointer's way to the side panel (the keyboard's is Space): shown on a
 * row's or card's hover, since a click on the task itself opens its note.
 */
export function PeekButton({ issue, className }: { issue: Issue; className?: string }) {
  const t = useT();
  const peek = useContext(IssueMeta).peek;
  return (
    <button
      type="button"
      aria-label={t("projects.preview")}
      title={t("projects.preview")}
      // Not the start of a card drag.
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        peek(issue);
      }}
      className={cx(
        "press grid h-6 w-6 shrink-0 place-items-center rounded text-faint opacity-0 transition-[opacity,color,background-color] duration-100 hover:bg-hover hover:text-ink focus-visible:opacity-100 group-hover:opacity-100",
        className,
      )}
    >
      <IconLayoutSidebarRight size={14} stroke={1.75} />
    </button>
  );
}

export function useStale(issue: Issue) {
  return useContext(IssueMeta).stale.has(issueKey(issue));
}

/** `2/5` of the tasks nested under this one; nothing when it has none. */
export function SubtaskProgress({ issue }: { issue: Issue }) {
  const t = useT();
  const progress = useContext(IssueMeta).progress.get(issueKey(issue));
  if (!progress) return null;
  const label = t("projects.subtasks", { done: progress.done, total: progress.total });
  return (
    <span
      title={label}
      aria-label={label}
      className="flex shrink-0 items-center gap-0.5 text-[11px] tabular-nums text-faint"
    >
      <IconSubtask size={12} stroke={1.75} />
      {progress.done}/{progress.total}
    </span>
  );
}

/**
 * The keyboard cursor of the projects tab, outside React state: a move
 * re-renders the two rows whose answer to "is it me?" changed, not the view.
 */
export interface CursorStore {
  get(): string | null;
  set(key: string | null): void;
  subscribe(listener: () => void): () => void;
}

export function createCursorStore(): CursorStore {
  let value: string | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(key) {
      if (key === value) return;
      value = key;
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const IssueCursor = createContext<CursorStore | null>(null);

export function useIsCursor(issue: Issue) {
  const store = useContext(IssueCursor);
  const key = issueKey(issue);
  const subscribe = useCallback((listener: () => void) => store?.subscribe(listener) ?? (() => undefined), [store]);
  return useSyncExternalStore(subscribe, () => store?.get() === key);
}

/**
 * The claiming agent's badge; once the claim is left behind, a faded badge
 * that moves the task back to To do when clicked.
 */
export function ClaimBadge({ issue }: { issue: Issue }) {
  const t = useT();
  const { stale, release } = useContext(IssueMeta);
  if (!issue.agent) return null;
  if (!stale.has(issueKey(issue))) return <AgentBadge name={issue.agent} />;
  return (
    <button
      type="button"
      title={t("projects.claimStaleHint", { name: issue.agent })}
      onClick={(event) => {
        event.stopPropagation();
        release(issue);
      }}
      onPointerDown={(event) => event.stopPropagation()}
      className="press flex shrink-0 items-center gap-1 rounded border border-dashed border-line px-1.5 text-[11px] leading-[16px] text-faint transition-colors hover:border-muted hover:text-ink"
    >
      <span className="opacity-60">
        <AgentMark name={issue.agent} />
      </span>
      {t("projects.claimStale")}
    </button>
  );
}

/** Who finished a task; a click shows what it changed for it. */
export function DoneBadge({ issue }: { issue: Issue }) {
  const t = useT();
  const { showChanges } = useContext(IssueMeta);
  if (!issue.doneBy) return null;
  return (
    <button
      type="button"
      title={t("projects.changesHint", { name: issue.doneBy })}
      onClick={(event) => {
        event.stopPropagation();
        showChanges(issue);
      }}
      onPointerDown={(event) => event.stopPropagation()}
      className="press flex shrink-0 items-center gap-1 rounded bg-sunken px-1.5 text-[11px] leading-[18px] text-muted transition-colors hover:text-ink"
    >
      <AgentMark name={issue.doneBy} />
      {issue.doneBy}
    </button>
  );
}

/** Created / finished day of an issue; the full times are in the tooltip. */
export function StampLabel({ issue }: { issue: Issue }) {
  const t = useT();
  const shown = shownStamp(issue);
  if (!shown) return null;
  const ended = issue.status === "done" || issue.status === "canceled";
  const tip = [
    issue.created && t("projects.stampCreated", { time: stampText(issue.created) }),
    ended && issue.closed && t(issue.status === "done" ? "projects.stampDone" : "projects.stampCanceled", { time: stampText(issue.closed) }),
  ]
    .filter(Boolean)
    .join("\n");
  const Icon = ended && issue.closed ? (issue.status === "done" ? IconCalendarCheck : IconCalendarX) : IconCalendarPlus;
  return (
    <span title={tip} className="flex shrink-0 items-center gap-0.5 text-[11px] tabular-nums text-faint">
      <Icon size={12} stroke={1.75} />
      {stampDay(shown)}
    </span>
  );
}

/**
 * Open an issue: a line that is just a link to a note (`- [ ] [Spec](spec.md)`)
 * is an issue with its own page, so that page; otherwise the line in its note.
 */
export function openIssue(issue: Issue) {
  const page = issueOwnPage(issue);
  if (page) openNoteAt(page, page);
  else openNoteAt(issue.rel, issue.rel, issue.title);
}

/** The note a task line is nothing but a link to (its own page), if it is one. */
export function issueOwnPage(issue: Issue): string | null {
  const linked = /^\[[^\]]+\]\(([^)\s]+)\)$/.exec(issue.title.trim());
  return linked ? hrefToRel(linked[1]) : null;
}
