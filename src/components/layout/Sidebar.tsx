import {
  IconArrowLeft,
  IconCalendar,
  IconChevronRight,
  IconClock,
  IconFilePlus,
  IconFolderPlus,
  IconHash,
  IconLayoutGrid,
  IconListCheck,
  IconPin,
  IconSearch,
  IconSortAscendingLetters,
  IconTextScan2,
  IconX,
} from "@tabler/icons-react";
import { motion } from "motion/react";
import { useEffect } from "react";
import { ActionSwapButton } from "@/components/motion/action-swap";
import { SearchPanel } from "@/components/search/SearchPanel";
import { EntryTitle } from "@/components/tree/EntryTitle";
import { FileTree } from "@/components/tree/FileTree";
import { RecentList, ReviewList } from "@/components/tree/SidebarFeeds";
import { Tooltip } from "@/components/ui/Tooltip";
import { SPRING_LAYOUT } from "@/lib/ease";
import { vaultNote } from "@/lib/noteRef";
import { findTreeNode, flattenNotes, folderCrumbs } from "@/lib/tree";
import type { TreeSort } from "@/lib/types";
import { cx, isMac, keyLabel } from "@/lib/utils";
import { useT } from "@/stores/locale";
import { useProjects } from "@/stores/projects";
import { useReview } from "@/stores/review";
import { useSearch } from "@/stores/search";
import { type SidebarMode, useSidebarNav } from "@/stores/sidebarNav";
import { useUi } from "@/stores/ui";
import { activeDir, useVault } from "@/stores/vault";

export function Sidebar() {
  const tree = useVault((s) => s.tree);
  const pinned = useVault((s) => s.pinned);
  const togglePin = useVault((s) => s.togglePin);
  const createNote = useVault((s) => s.createNote);
  const createFolder = useVault((s) => s.createFolder);
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const setTagsOpen = useUi((s) => s.setTagsOpen);
  const treeSort = useVault((s) => s.treeSort);
  const setTreeSort = useVault((s) => s.setTreeSort);
  const root = useVault((s) => s.root);
  const vaultVersion = useVault((s) => s.vaultVersion);
  const searching = useSearch((s) => s.open);
  const mode = useSidebarNav((s) => s.mode);
  const setMode = useSidebarNav((s) => s.setMode);
  const focusDir = useSidebarNav((s) => s.focusDir);
  const setFocusDir = useSidebarNav((s) => s.setFocusDir);
  const stepUp = useSidebarNav((s) => s.stepUp);
  const pendingCount = useReview((s) => Object.keys(s.pending).length);
  const t = useT();

  useEffect(() => {
    if (root) {
      useProjects.getState().restore(root);
      useSidebarNav.getState().restore(root);
    }
    // Another vault: its search starts empty.
    useSearch.getState().reset(root);
  }, [root]);
  useEffect(() => {
    if (useProjects.getState().root) void useProjects.getState().load();
  }, [vaultVersion]);
  useEffect(() => {
    if (mode === "review" && pendingCount === 0) setMode("tree");
  }, [mode, pendingCount, setMode]);

  const focusedNode = focusDir ? findTreeNode(tree, focusDir) : null;
  const focusedFolder = focusedNode?.kind === "folder" ? focusedNode : null;
  const crumbs = focusedFolder ? folderCrumbs(focusedFolder.rel) : [];
  const createTargetDir = focusedFolder ? focusedFolder.rel : activeDir(useVault.getState());
  const newFolderDir = focusedFolder ? focusedFolder.rel : "";

  const modes: Array<{ id: SidebarMode; label: string; count?: number }> = [
    { id: "tree", label: t("tree.modeTree") },
    { id: "recent", label: t("tree.modeRecent") },
    ...(pendingCount > 0 ? [{ id: "review" as const, label: t("tree.modeReview"), count: pendingCount }] : []),
  ];

  return (
    <aside className="paper-side relative flex h-full w-full shrink-0 flex-col border-r border-line-soft bg-panel">
      {/* drag region + traffic-light clearance */}
      <div data-tauri-drag-region className={cx("flex items-end px-3 pb-1", isMac() ? "h-12" : "h-3")} />

      {searching ? (
        <SearchPanel />
      ) : (
        <>
          <div className="px-2 pb-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex w-full items-center gap-2 rounded-md border border-line-soft bg-bg px-2.5 py-1.5 text-[12.5px] text-faint transition-colors duration-100 hover:border-line hover:text-muted"
            >
              <IconSearch size={14} stroke={2} className="shrink-0" />
              <span>{t("sidebar.search")}</span>
              <kbd className="ml-auto rounded border border-line bg-panel px-1 font-mono text-[10px] leading-4 text-faint">
                {keyLabel("⌘K")}
              </kbd>
            </button>
            <div className="mt-1.5 flex flex-col gap-px">
              <QuickRow
                icon={<IconCalendar size={14} stroke={1.75} />}
                label={t("daily.new")}
                keys={keyLabel("⌘J")}
                onClick={() => void useVault.getState().openDailyNote()}
              />
              <QuickRow
                icon={<IconLayoutGrid size={14} stroke={1.75} />}
                label={t("library.title")}
                onClick={() => useVault.getState().setView({ type: "library" })}
              />
              <QuickRow
                icon={<IconTextScan2 size={14} stroke={1.75} />}
                label={t("search.title")}
                keys={keyLabel("⌘⇧K")}
                onClick={() => useSearch.getState().show()}
              />
              <QuickRow
                icon={<IconListCheck size={14} stroke={1.75} />}
                label={t("tasks.title")}
                onClick={() => useProjects.getState().open(useProjects.getState().selected)}
              />
            </div>
          </div>

          {pinned.length > 0 && (
            <div className="px-2 pb-2">
              <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
                {t("pinned.title")}
              </div>
              {pinned.map((rel) => {
                const node = flattenNotes(tree).find((n) => n.rel === rel);
                return (
                  <div
                    key={rel}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      const vault = useVault.getState();
                      vault.expandTo(rel);
                      vault.setView({ type: "note", note: vaultNote(rel) });
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        const vault = useVault.getState();
                        vault.expandTo(rel);
                        vault.setView({ type: "note", note: vaultNote(rel) });
                      }
                    }}
                    className="group flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-left text-[13px] text-ink transition-colors duration-100 hover:bg-hover"
                  >
                    <IconPin size={12} stroke={2} className="shrink-0 text-faint" />
                    <EntryTitle
                      name={node?.name ?? rel.replace(/\.md$/i, "")}
                      className="flex-1"
                    />
                    <button
                      type="button"
                      aria-label={t("pinned.remove")}
                      onClick={(event) => {
                        event.stopPropagation();
                        void togglePin(rel);
                      }}
                      className="shrink-0 rounded p-0.5 text-faint opacity-0 transition-opacity duration-100 hover:text-ink group-hover:opacity-100"
                    >
                      <IconX size={12} stroke={2} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quiet mode strip (Index / Recent / Review) + tree actions */}
          <div className="flex items-center justify-between border-t border-line-soft/70 pl-3 pr-2 pb-1 pt-2">
            <div role="tablist" aria-label={t("tree.aria")} className="flex items-center gap-2.5">
              {modes.map((tab) => {
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMode(tab.id)}
                    className={cx(
                      "relative flex items-center gap-1 pb-1 text-[11.5px] font-medium transition-colors duration-100",
                      active ? "text-ink" : "text-faint hover:text-muted",
                    )}
                  >
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span className="font-mono text-[10px] tabular-nums text-faint">
                        {tab.count}
                      </span>
                    )}
                    {active && (
                      <motion.span
                        layoutId="ornata-sidebar-mode"
                        transition={SPRING_LAYOUT}
                        className="absolute inset-x-0 -bottom-px h-[1.5px] rounded-full bg-ink/70"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-0.5">
              {mode === "tree" && (
                <ActionSwapButton
                  items={[
                    { id: "name", label: t("tree.sortName"), icon: <IconSortAscendingLetters size={14.5} stroke={1.75} />, ariaLabel: t("tree.sortName") },
                    { id: "modified", label: t("tree.sortModified"), icon: <IconClock size={14} stroke={1.75} />, ariaLabel: t("tree.sortModified") },
                  ]}
                  value={treeSort}
                  onValueChange={(value) => setTreeSort(value as TreeSort)}
                  variant="ghost"
                  size="icon"
                  className="h-6.5 w-6.5 rounded-md text-faint hover:text-muted"
                />
              )}
              <IconAction label={t("tags.title")} onClick={() => setTagsOpen(true)}>
                <IconHash size={14} stroke={1.75} />
              </IconAction>
              <IconAction
                label={t("common.newNote")}
                onClick={() => createNote(createTargetDir)}
              >
                <IconFilePlus size={14} stroke={1.75} />
              </IconAction>
              <IconAction
                label={t("common.newFolder")}
                onClick={() => createFolder(newFolderDir, t("common.untitled"))}
              >
                <IconFolderPlus size={14} stroke={1.75} />
              </IconAction>
            </div>
          </div>

          {/* Folder focus header (drill-down scope) */}
          {focusedFolder && (
            <div className="mx-2 mb-1.5 rounded-md border border-line-soft bg-bg/75 px-2 py-1.5">
              <div className="flex items-center gap-1">
                <Tooltip label={t("tree.stepUp")}>
                  <button
                    type="button"
                    aria-label={t("tree.stepUp")}
                    onClick={stepUp}
                    className="grid h-5 w-5 shrink-0 place-items-center rounded text-faint transition-colors duration-100 hover:bg-hover hover:text-ink"
                  >
                    <IconArrowLeft size={13} stroke={2} />
                  </button>
                </Tooltip>
                <EntryTitle
                  name={focusedFolder.name}
                  className="flex-1 text-[12.5px] font-medium text-ink"
                />
                <Tooltip label={t("tree.exitFocus")}>
                  <button
                    type="button"
                    aria-label={t("tree.exitFocus")}
                    onClick={() => setFocusDir(null)}
                    className="grid h-5 w-5 shrink-0 place-items-center rounded text-faint transition-colors duration-100 hover:bg-hover hover:text-ink"
                  >
                    <IconX size={12.5} stroke={2} />
                  </button>
                </Tooltip>
              </div>
              {crumbs.length > 1 && (
                <div className="mt-1 flex flex-wrap items-center gap-0.5 pl-1 text-[10.5px] text-faint">
                  <button
                    type="button"
                    onClick={() => setFocusDir(null)}
                    className="rounded px-0.5 transition-colors duration-100 hover:text-ink"
                  >
                    {t("tree.allNotes")}
                  </button>
                  {crumbs.slice(0, -1).map((crumb) => (
                    <span key={crumb.rel} className="flex items-center gap-0.5">
                      <IconChevronRight size={10} stroke={2} className="opacity-60" />
                      <button
                        type="button"
                        onClick={() => setFocusDir(crumb.rel)}
                        className="max-w-[96px] truncate rounded px-0.5 transition-colors duration-100 hover:text-ink"
                      >
                        {crumb.name}
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {mode === "tree" ? (
            <FileTree />
          ) : mode === "recent" ? (
            <RecentList />
          ) : (
            <ReviewList />
          )}
        </>
      )}
    </aside>
  );
}

function QuickRow({
  icon,
  label,
  keys,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  keys?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-[28px] w-full items-center gap-2.5 rounded-md px-2.5 text-[12.5px] text-muted transition-colors duration-100 hover:bg-hover hover:text-ink"
    >
      <span className="shrink-0 text-faint">{icon}</span>
      <span className="truncate">{label}</span>
      {keys && (
        <kbd className="ml-auto font-mono text-[10px] font-normal text-faint">{keys}</kbd>
      )}
    </button>
  );
}

function IconAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip label={label}>
      <button
        type="button"
        onClick={onClick}
        className="grid h-6.5 w-6.5 place-items-center rounded-md text-faint transition-colors duration-100 hover:bg-hover hover:text-ink"
      >
        {children}
      </button>
    </Tooltip>
  );
}
