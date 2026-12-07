import { IconChecks, IconLayoutSidebarRight } from "@tabler/icons-react";
import { motion } from "motion/react";
import { useMemo } from "react";
import { AgentTouch } from "@/components/mcp/AgentTouch";
import { AgentMark } from "@/components/projects/issueIcons";
import { SPRING_LAYOUT } from "@/lib/ease";
import { relIsUnder, vaultNote } from "@/lib/noteRef";
import { openRelAside } from "@/lib/openAside";
import {
  findTreeNode,
  flattenNotes,
  recentBands,
  type RecentBandKey,
} from "@/lib/tree";
import { cx, parentDir } from "@/lib/utils";
import { useT } from "@/stores/locale";
import { useReview } from "@/stores/review";
import { useSidebarNav } from "@/stores/sidebarNav";
import { useVault } from "@/stores/vault";
import { EntryTitle } from "./EntryTitle";

const BAND_LABEL: Record<RecentBandKey, "tree.bandToday" | "tree.bandWeek" | "tree.bandMonth" | "tree.bandEarlier"> = {
  today: "tree.bandToday",
  week: "tree.bandWeek",
  month: "tree.bandMonth",
  earlier: "tree.bandEarlier",
};

/** Short folder label for a note row, relative to `focusDir` if set. */
function folderHint(rel: string, focusDir: string | null): string {
  const dir = parentDir(rel);
  if (!dir) return "";
  if (focusDir && dir === focusDir) return "";
  if (focusDir && dir.startsWith(`${focusDir}/`)) {
    const relative = dir.slice(focusDir.length + 1);
    return relative.split("/").pop() ?? relative;
  }
  return dir.split("/").pop() ?? dir;
}

/**
 * Nearness-banded recent notes (Today / Last 7 days / Last 30 days / Earlier),
 * scoped to `focusDir` when a folder is focused. Opening a note does not
 * reshuffle the list.
 */
export function RecentList() {
  const t = useT();
  const tree = useVault((s) => s.tree);
  const view = useVault((s) => s.view);
  const setView = useVault((s) => s.setView);
  const expandTo = useVault((s) => s.expandTo);
  const focusDir = useSidebarNav((s) => s.focusDir);
  const pending = useReview((s) => s.pending);

  const activeRel =
    view?.type === "note" && view.note.kind === "vault"
      ? view.note.rel
      : null;

  const bands = useMemo(() => {
    const focused = focusDir ? findTreeNode(tree, focusDir) : null;
    const scope = focused?.kind === "folder" ? (focused.children ?? []) : tree;
    return recentBands(flattenNotes(scope));
  }, [tree, focusDir]);

  return (
    <div
      role="list"
      aria-label={t("tree.modeRecent")}
      className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto px-2 pb-6 pt-0.5"
    >
      {bands.map(({ band, notes }) => (
        <div key={band} className="mb-3 last:mb-0">
          <div className="px-2 pb-1 text-[10.5px] font-medium uppercase tracking-[0.06em] text-faint">
            {t(BAND_LABEL[band])}
          </div>
          {notes.map((note) => {
            const isActive = activeRel === note.rel;
            const hint = folderHint(note.rel, focusDir);
            const hasPending = Boolean(pending[note.rel]);
            return (
              <div
                key={note.rel}
                role="listitem"
                onClick={() => {
                  expandTo(note.rel);
                  setView({ type: "note", note: vaultNote(note.rel) });
                }}
                className={cx(
                  "group relative flex h-[29px] cursor-pointer items-center rounded-md px-2 text-[13px] transition-colors duration-100",
                  isActive ? "text-ink" : "text-muted hover:bg-hover hover:text-ink",
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="ornata-recent-active"
                    transition={SPRING_LAYOUT}
                    className="pointer-events-none absolute inset-0 rounded-md bg-active"
                  />
                )}
                <div className="relative z-10 flex min-w-0 flex-1 items-center gap-1.5">
                  <EntryTitle name={note.name} className={cx(isActive && "font-medium")} />
                  <div className="ml-auto flex shrink-0 items-center pl-1">
                    <div className="flex items-center gap-1.5 group-hover:hidden">
                      <AgentTouch rel={note.rel} />
                      {hasPending && (
                        <span
                          title={t("review.note", { who: pending[note.rel].agent })}
                          className="size-1.5 shrink-0 rounded-full bg-ink/60"
                        />
                      )}
                      {hint && (
                        <span className="max-w-[74px] truncate text-[11px] text-faint/85">
                          {hint}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={t("split.openAside")}
                      title={t("split.openAside")}
                      onClick={(event) => {
                        event.stopPropagation();
                        openRelAside(note.rel);
                      }}
                      className="hidden h-5 w-5 place-items-center rounded text-faint transition-colors duration-100 hover:bg-active hover:text-ink group-hover:grid"
                    >
                      <IconLayoutSidebarRight size={12.5} stroke={1.85} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ))}
      {bands.length === 0 && (
        <p className="px-2 pt-2 text-[12.5px] leading-relaxed text-faint">
          {t("tree.recentEmpty")}
        </p>
      )}
    </div>
  );
}

/**
 * Notes modified by agents that the user hasn't opened yet (`stores/review.ts`),
 * surfaced right in the sidebar with one-click mark-all-seen.
 */
export function ReviewList() {
  const t = useT();
  const tree = useVault((s) => s.tree);
  const view = useVault((s) => s.view);
  const setView = useVault((s) => s.setView);
  const expandTo = useVault((s) => s.expandTo);
  const focusDir = useSidebarNav((s) => s.focusDir);
  const pending = useReview((s) => s.pending);
  const markAllSeen = useReview((s) => s.markAllSeen);

  const activeRel =
    view?.type === "note" && view.note.kind === "vault"
      ? view.note.rel
      : null;

  const items = useMemo(() => {
    const all = Object.entries(pending)
      .map(([rel, info]) => ({
        rel,
        name: findTreeNode(tree, rel)?.name ?? rel.split("/").pop()?.replace(/\.md$/i, "") ?? rel,
        agent: info.agent,
        at: info.at,
      }))
      .sort((a, b) => b.at - a.at);
    if (!focusDir) return all;
    const scoped = all.filter((item) => relIsUnder(item.rel, focusDir));
    return scoped.length > 0 ? scoped : all;
  }, [pending, tree, focusDir]);

  return (
    <div
      role="list"
      aria-label={t("review.title")}
      className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto px-2 pb-6 pt-0.5"
    >
      {items.length > 0 && (
        <div className="mb-1 flex items-center justify-between px-2 pb-0.5">
          <span className="text-[11px] text-faint">{t("review.hint")}</span>
          <button
            type="button"
            onClick={markAllSeen}
            title={t("review.allSeen")}
            className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted transition-colors duration-100 hover:bg-hover hover:text-ink"
          >
            <IconChecks size={12} stroke={2} />
            <span>{t("review.allSeen")}</span>
          </button>
        </div>
      )}
      {items.map((item) => {
        const isActive = activeRel === item.rel;
        const hint = folderHint(item.rel, focusDir);
        return (
          <div
            key={item.rel}
            role="listitem"
            onClick={() => {
              expandTo(item.rel);
              setView({ type: "note", note: vaultNote(item.rel) });
            }}
            className={cx(
              "group relative flex h-[30px] cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] transition-colors duration-100",
              isActive ? "bg-active text-ink" : "text-muted hover:bg-hover hover:text-ink",
            )}
          >
            <span className="shrink-0 text-muted" title={t("review.note", { who: item.agent })}>
              <AgentMark name={item.agent} size={12} />
            </span>
            <EntryTitle name={item.name} className={cx("flex-1", isActive && "font-medium")} />
            {hint && (
              <span className="max-w-[70px] shrink-0 truncate text-[11px] text-faint/85">
                {hint}
              </span>
            )}
          </div>
        );
      })}
      {items.length === 0 && (
        <p className="px-2 pt-2 text-[12.5px] leading-relaxed text-faint">
          {t("tree.reviewEmpty")}
        </p>
      )}
    </div>
  );
}
