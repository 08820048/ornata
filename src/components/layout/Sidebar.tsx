import {
  IconCalendar,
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
import { SPRING_LAYOUT } from "@/lib/ease";
import { ActionSwapButton } from "@/components/motion/action-swap";
import { flattenNotes } from "@/lib/tree";
import { FileTree } from "@/components/tree/FileTree";
import { ProjectsSidebar } from "@/components/projects/ProjectsSidebar";
import { SearchPanel } from "@/components/search/SearchPanel";
import { TraySection } from "@/components/layout/TraySection";
import { useSearch } from "@/stores/search";
import { useProjects, type SidebarMode } from "@/stores/projects";
import { useEffect } from "react";
import { Tooltip } from "@/components/ui/Tooltip";
import { useUi } from "@/stores/ui";
import { vaultNote } from "@/lib/noteRef";
import type { TreeSort } from "@/lib/types";
import { cx, isMac, keyLabel } from "@/lib/utils";
import { activeDir, useVault } from "@/stores/vault";
import { useT } from "@/stores/locale";

export function Sidebar() {
  const name = useVault((s) => s.name);
  const tree = useVault((s) => s.tree);
  const pinned = useVault((s) => s.pinned);
  const togglePin = useVault((s) => s.togglePin);
  const createNote = useVault((s) => s.createNote);
  const createFolder = useVault((s) => s.createFolder);
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const setTasksOpen = useUi((s) => s.setTasksOpen);
  const setTagsOpen = useUi((s) => s.setTagsOpen);
  const treeSort = useVault((s) => s.treeSort);
  const setTreeSort = useVault((s) => s.setTreeSort);
  const root = useVault((s) => s.root);
  const vaultVersion = useVault((s) => s.vaultVersion);
  const mode = useProjects((s) => s.sidebar);
  const searching = useSearch((s) => s.open);
  const t = useT();

  useEffect(() => {
    if (root) useProjects.getState().restore(root);
    // Another vault: its search starts empty.
    useSearch.getState().reset(root);
  }, [root]);
  useEffect(() => {
    if (useProjects.getState().root) void useProjects.getState().load();
  }, [vaultVersion]);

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
                onClick={() => setTasksOpen(true)}
              />
            </div>
            <ModeSwitch mode={mode} />
          </div>

          {mode === "projects" ? (
            <ProjectsSidebar />
          ) : (
            <>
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
                        <span className="min-w-0 flex-1 truncate">
                          {node?.name ?? rel.replace(/\.md$/i, "")}
                        </span>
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

              <TraySection />

              <div className="flex items-center justify-between pl-4 pr-2 pb-1">
                <span
                  className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-faint"
                  title={name}
                >
                  {name || t("common.notes")}
                </span>
                <div className="flex items-center gap-0.5">
                  <ActionSwapButton
                    items={[
                      { id: "name", label: t("tree.sortName"), icon: <IconSortAscendingLetters size={15} stroke={1.75} />, ariaLabel: t("tree.sortName") },
                      { id: "modified", label: t("tree.sortModified"), icon: <IconClock size={14.5} stroke={1.75} />, ariaLabel: t("tree.sortModified") },
                    ]}
                    value={treeSort}
                    onValueChange={(value) => setTreeSort(value as TreeSort)}
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-md text-faint hover:text-muted"
                  />
                  <IconAction label={t("tags.title")} onClick={() => setTagsOpen(true)}>
                    <IconHash size={14.5} stroke={1.75} />
                  </IconAction>
                  <IconAction
                    label={t("common.newNote")}
                    onClick={() => createNote(activeDir(useVault.getState()))}
                  >
                    <IconFilePlus size={14.5} stroke={1.75} />
                  </IconAction>
                  <IconAction
                    label={t("common.newFolder")}
                    onClick={() => createFolder("", t("common.untitled"))}
                  >
                    <IconFolderPlus size={14.5} stroke={1.75} />
                  </IconAction>
                </div>
              </div>

              <FileTree />
            </>
          )}
        </>
      )}
    </aside>
  );
}

/** Notes or projects in the sidebar. Picking projects also shows the projects tab. */
function ModeSwitch({ mode }: { mode: SidebarMode }) {
  const t = useT();
  const pick = (next: SidebarMode) => {
    useProjects.getState().setSidebar(next);
    if (next === "projects") {
      const { selected } = useProjects.getState();
      if (selected) useProjects.getState().open(selected);
    }
  };
  return (
    <div role="tablist" className="mt-2 grid grid-cols-2 rounded-md bg-sunken p-0.5">
      {(["notes", "projects"] as const).map((value) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={mode === value}
          onClick={() => pick(value)}
          className={cx(
            "relative isolate rounded-[5px] py-[3px] text-[12px] transition-colors duration-100",
            mode === value ? "text-ink" : "text-muted hover:text-ink",
          )}
        >
          {mode === value && (
            <motion.span
              layoutId="sidebar-mode-active"
              initial={false}
              transition={SPRING_LAYOUT}
              className="absolute inset-0 -z-10 rounded-[5px] bg-bg shadow-sm"
            />
          )}
          {t(value === "notes" ? "common.notes" : "projects.title")}
        </button>
      ))}
    </div>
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
