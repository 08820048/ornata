import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  IconChevronRight,
  IconFilePlus,
  IconFileText,
  IconFocus2,
  IconFolder,
  IconFolderOpen,
  IconFolderPlus,
  IconFolderSymlink,
  IconLayoutKanban,
  IconLayoutSidebarRight,
  IconListCheck,
  IconPencil,
  IconPin,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import { AnimatePresence, motion } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { ipc } from "@/lib/ipc";
import { useProjects } from "@/stores/projects";
import {
  canMoveInto,
  countNotes,
  findTreeNode,
  sortChildren,
  topLevelRels,
} from "@/lib/tree";
import type { TreeNode, TreeSort } from "@/lib/types";
import { EASE_OUT, glide, MOTION, SPRING_LAYOUT } from "@/lib/ease";
import { openRelAside } from "@/lib/openAside";
import { relIsUnder, vaultNote } from "@/lib/noteRef";
import { cx, isMac, parentDir } from "@/lib/utils";
import { MoveDialog } from "@/components/library/MoveDialog";
import { AgentTouch } from "@/components/mcp/AgentTouch";
import { useReview } from "@/stores/review";
import { useSidebarNav } from "@/stores/sidebarNav";
import { modKey, type Pick, useTreeSelection } from "./useTreeSelection";
import { useVault } from "@/stores/vault";
import {
  ContextMenu,
  type MenuItem,
  type MenuPosition,
} from "@/components/ui/ContextMenu";
import { EntryTitle } from "./EntryTitle";
import { useT } from "@/stores/locale";

const ROOT_DROP_ID = "ornata:notes-root";

const treeCollisionDetection: CollisionDetection = (args) => {
  const collisions = pointerWithin(args);
  const folderCollisions = collisions.filter(
    (collision) => collision.id !== ROOT_DROP_ID,
  );
  return folderCollisions.length > 0 ? folderCollisions : collisions;
};

interface TreeApi {
  renaming: string | null;
  setRenaming: (rel: string | null) => void;
  focusRel: string | null;
  setFocusRel: (rel: string | null) => void;
  /** What is being dragged: the selection when the row picked up is in it, else that row. */
  dragged: string[];
  openMenu: (position: MenuPosition, node: TreeNode) => void;
  treeSort: TreeSort;
  /** Rows picked with ⌘/Ctrl- or ⇧-click (or ⇧↑/⇧↓) for a batch move or trash. */
  selected: ReadonlySet<string>;
  /** A click with a modifier changes the selection (and returns true); a plain one clears it. */
  pick: (rel: string, how: Pick) => boolean;
  clearSelection: () => void;
  trashSelection: (fallback: string) => void;
  focusFolder: (rel: string) => void;
}

const TreeContext = createContext<TreeApi | null>(null);

export function FileTree() {
  const t = useT();
  const tree = useVault((s) => s.tree);
  const treeSort = useVault((s) => s.treeSort);
  const moveEntry = useVault((s) => s.moveEntry);
  const focusDir = useSidebarNav((s) => s.focusDir);
  const focusDirection = useSidebarNav((s) => s.focusDirection);
  const setFocusDir = useSidebarNav((s) => s.setFocusDir);

  const [renaming, setRenaming] = useState<string | null>(null);
  const [focusRel, setFocusRel] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const { selected, setSelected, pick, clearSelection } = useTreeSelection(tree);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const focusedNode = focusDir ? findTreeNode(tree, focusDir) : null;
  const focusedFolder = focusedNode?.kind === "folder" ? focusedNode : null;
  const visibleTree = focusedFolder ? (focusedFolder.children ?? []) : tree;
  const rootDir = focusedFolder ? focusedFolder.rel : "";

  useEffect(() => {
    if (focusDir && tree.length > 0 && !focusedFolder) {
      setFocusDir(null);
    }
  }, [focusDir, tree, focusedFolder, setFocusDir]);

  const [moving, setMoving] = useState<TreeNode[] | null>(null);
  const [menu, setMenu] = useState<{
    position: MenuPosition;
    node: TreeNode;
  } | null>(null);
  const dragged = dragging ? (selected.has(dragging) ? topLevelRels(selected) : [dragging]) : [];

  const trashSelection = useCallback(
    (fallback: string) => {
      const rels = selected.size > 0 ? [...selected] : [fallback];
      setSelected(new Set());
      void useVault.getState().deleteEntries(rels);
    },
    [selected, setSelected],
  );

  const openMenu = useCallback(
    (position: MenuPosition, node: TreeNode) => setMenu({ position, node }),
    [],
  );

  const focusFolder = useCallback(
    (rel: string) => {
      clearSelection();
      setFocusDir(rel);
    },
    [clearSelection, setFocusDir],
  );

  const finishDrag = ({ over }: DragEndEvent) => {
    const rels = dragged;
    setDragging(null);
    if (!over) return;
    const dir = String(over.data.current?.dir ?? "");
    const movable = rels.filter((rel) => canMoveInto(rel, dir));
    if (movable.length === 0) return;
    if (rels.length > 1) {
      setSelected(new Set());
      void useVault.getState().moveEntries(movable, dir);
    } else {
      moveEntry(movable[0], dir);
    }
  };
  const draggedNode = dragging ? findTreeNode(tree, dragging) : null;

  useEffect(() => {
    const currentView = useVault.getState().view;
    const activeRel =
      currentView?.type === "note" && currentView.note.kind === "vault"
        ? currentView.note.rel
        : null;
    if (focusRel && findTreeNode(visibleTree, focusRel)) return;
    setFocusRel(activeRel && findTreeNode(visibleTree, activeRel) ? activeRel : visibleTree[0]?.rel ?? null);
  }, [visibleTree, focusRel]);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={treeCollisionDetection}
      onDragStart={({ active }) => setDragging(String(active.id))}
      onDragCancel={() => setDragging(null)}
      onDragEnd={finishDrag}
    >
      <TreeContext.Provider
        value={{
          renaming,
          setRenaming,
          focusRel,
          setFocusRel,
          dragged,
          openMenu,
          treeSort,
          selected,
          pick,
          clearSelection,
          trashSelection,
          focusFolder,
        }}
      >
        <TreeList
          tree={visibleTree}
          rootDir={rootDir}
          direction={focusDirection}
          dragged={dragged}
          onBackgroundClick={clearSelection}
        />
        {menu && (
          <ContextMenu
            position={menu.position}
            items={selected.size > 1 && selected.has(menu.node.rel) ? selectionItems() : menuItems(menu.node)}
            onClose={() => setMenu(null)}
          />
        )}
        <MoveDialog
          nodes={moving}
          onClose={() => {
            setMoving(null);
            setSelected(new Set());
          }}
        />
        <DragOverlay dropAnimation={null}>
          {draggedNode ? <DragPreview node={draggedNode} count={dragged.length} /> : null}
        </DragOverlay>
      </TreeContext.Provider>
    </DndContext>
  );

  /** The menu on a row of a selection: what can be done to all of it at once. */
  function selectionItems(): MenuItem[] {
    const rels = topLevelRels(selected);
    const nodes = rels.map((rel) => findTreeNode(tree, rel)).filter((node): node is TreeNode => node !== null);
    return [
      {
        label: t("tree.moveSelected", { count: nodes.length }),
        icon: IconFolderSymlink,
        onSelect: () => setMoving(nodes),
      },
      {
        label: t("tree.trashSelected", { count: nodes.length }),
        icon: IconTrash,
        danger: true,
        onSelect: () => trashSelection(rels[0]),
      },
    ];
  }

  function menuItems(node: TreeNode): MenuItem[] {
    const vault = useVault.getState();
    const items: MenuItem[] = [];
    if (node.kind === "note") {
      items.push({
        label: t("split.openAside"),
        icon: IconLayoutSidebarRight,
        onSelect: () => openRelAside(node.rel),
      });
      items.push({
        label: vault.pinned.includes(node.rel) ? t("pinned.remove") : t("pinned.add"),
        icon: IconPin,
        onSelect: () => void vault.togglePin(node.rel),
      });
    }
    if (node.kind === "folder") {
      items.push(
        {
          label: t("tree.focusFolder"),
          icon: IconFocus2,
          onSelect: () => focusFolder(node.rel),
        },
        {
          label: t("common.newNote"),
          icon: IconFilePlus,
          onSelect: () => vault.createNote(node.rel),
        },
        {
          label: t("common.newFolder"),
          icon: IconFolderPlus,
          onSelect: async () => {
            const rel = await vault.createFolder(
              node.rel,
              t("common.untitled"),
            );
            if (rel) setRenaming(rel);
          },
        },
        ...(isProject(node.rel)
          ? [{ label: t("projects.showTasks"), icon: IconListCheck, onSelect: () => useProjects.getState().open(node.rel) }]
          : []),
        {
          label: isProject(node.rel) ? t("projects.unmark") : t("projects.mark"),
          icon: IconLayoutKanban,
          onSelect: () => void useProjects.getState().mark(node.rel, !isProject(node.rel)),
        },
      );
    }
    items.push(
      {
        label: t("tree.revealInFinder"),
        icon: IconFolderOpen,
        onSelect: () => {
          void ipc.revealEntry(node.rel).catch((error) => {
            toast.error(error instanceof Error ? error.message : String(error));
          });
        },
      },
      {
        label: t("tree.rename"),
        icon: IconPencil,
        onSelect: () => setRenaming(node.rel),
      },
      {
        label: t("tree.trash"),
        icon: IconTrash,
        danger: true,
        onSelect: () => vault.deleteEntry(node.rel),
      },
    );
    return items;
  }
}

const isProject = (rel: string) => useProjects.getState().projects.some((p) => p.rel === rel);

function DragPreview({ node, count }: { node: TreeNode; count: number }) {
  const t = useT();
  const isFolder = node.kind === "folder";
  return (
    <div className="flex h-[30px] w-[208px] items-center rounded-md border border-line bg-panel px-2 text-[13px] text-ink shadow-lg shadow-black/10">
      {isFolder ? (
        <IconFolder size={14} stroke={1.75} className="mr-2 shrink-0 text-faint" />
      ) : (
        <IconFileText size={14} stroke={1.75} className="mr-2 shrink-0 text-faint" />
      )}
      <EntryTitle name={node.name} className={cx(isFolder && "font-medium")} />
      {count > 1 && (
        <span className="ml-auto shrink-0 pl-2 text-[11px] text-faint">{t("tree.selectedCount", { count })}</span>
      )}
    </div>
  );
}

function TreeList({
  tree,
  rootDir,
  direction,
  dragged,
  onBackgroundClick,
}: {
  tree: TreeNode[];
  rootDir: string;
  direction: 1 | -1;
  dragged: string[];
  onBackgroundClick: () => void;
}) {
  const t = useT();
  const treeSort = useVault((s) => s.treeSort);
  const sorted = sortChildren(tree, treeSort);
  const eligible = dragged.some((rel) => parentDir(rel) !== rootDir);
  const { setNodeRef } = useDroppable({
    id: ROOT_DROP_ID,
    disabled: !eligible,
    data: { dir: rootDir },
  });

  return (
    <div
      ref={setNodeRef}
      role="tree"
      aria-label={t("tree.aria")}
      aria-multiselectable="true"
      onClick={(event) => {
        if (event.target === event.currentTarget) onBackgroundClick();
      }}
      className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto px-2 pb-6 pt-0.5"
    >
      <motion.div
        key={rootDir || "__root__"}
        initial={rootDir ? { opacity: 0, x: direction * 10 } : false}
        animate={{ opacity: 1, x: 0 }}
        transition={glide(MOTION.normal)}
      >
        {sorted.map((node) => (
          <Row key={node.rel} node={node} depth={0} />
        ))}
        {tree.length === 0 && (
          <p className="px-2 pt-2 text-[12.5px] leading-relaxed text-faint">
            {rootDir ? t("common.empty") : t("tree.empty")}
          </p>
        )}
      </motion.div>
    </div>
  );
}

function Row({ node, depth }: { node: TreeNode; depth: number }) {
  const t = useT();
  const api = useContext(TreeContext);
  const view = useVault((s) => s.view);
  const expanded = useVault((s) => s.expanded);
  const toggleExpanded = useVault((s) => s.toggleExpanded);
  const setView = useVault((s) => s.setView);
  const createNote = useVault((s) => s.createNote);

  const isFolder = node.kind === "folder";
  const isOpen = expanded.has(node.rel);
  const activeRel =
    view?.type === "note" && view.note.kind === "vault"
      ? view.note.rel
      : null;
  const isActive = !isFolder && activeRel === node.rel;
  const isActiveAncestor = isFolder && activeRel !== null && relIsUnder(activeRel, node.rel);
  const isRenaming = api?.renaming === node.rel;
  const isSelected = api?.selected.has(node.rel) ?? false;
  const project = useProjects((s) => isFolder && s.projects.some((p) => p.rel === node.rel));
  const pendingReview = useReview((s) =>
    isFolder
      ? Object.keys(s.pending).some((p) => p.startsWith(`${node.rel}/`))
      : Boolean(s.pending[node.rel]),
  );
  const noteCount = isFolder && !isOpen ? countNotes(node) : 0;

  const targetDir = isFolder ? node.rel : parentDir(node.rel);
  const invalidTarget =
    (api?.dragged.length ?? 0) === 0 ||
    !(api?.dragged.some((rel) => canMoveInto(rel, targetDir)) ?? false);

  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    isDragging,
  } = useDraggable({ id: node.rel, disabled: isRenaming });
  const { isOver, setNodeRef: setDropRef } = useDroppable({
    id: `drop:${node.rel}`,
    disabled: invalidTarget,
    data: { dir: targetDir },
  });
  const rowEl = useRef<HTMLDivElement | null>(null);
  const setRowRef = useCallback(
    (element: HTMLDivElement | null) => {
      rowEl.current = element;
      setDragRef(element);
      setDropRef(element);
    },
    [setDragRef, setDropRef],
  );
  // The open note's row scrolls into view when it becomes the active one
  // (a tab switch can reveal it deep inside a folder that was just opened).
  useEffect(() => {
    if (isActive) rowEl.current?.scrollIntoView?.({ block: "nearest" });
  }, [isActive]);

  const indentPx = 8 + depth * 14;
  // Notes omit the repeated document icon and align their label cleanly with
  // sibling folder titles (past the 14px chevron slot + 4px gap).
  const paddingLeft = isFolder ? indentPx : indentPx + 18;
  const railLeft = indentPx + 6;
  const showHoverActions = !isRenaming && !isSelected && !isDragging;

  return (
    <>
      <div
        ref={setRowRef}
        {...attributes}
        {...listeners}
        role="treeitem"
        aria-selected={isSelected || isActive}
        aria-expanded={isFolder ? isOpen : undefined}
        tabIndex={api?.focusRel === node.rel ? 0 : -1}
        className={cx(
          "group relative flex h-[29px] touch-none cursor-pointer items-center rounded-md pr-1.5 text-[13px] transition-colors duration-100",
          isSelected
            ? "bg-invert text-invert-ink"
            : isActive
              ? "text-ink"
              : isActiveAncestor
                ? "text-ink/85 hover:bg-hover hover:text-ink"
                : "text-muted hover:bg-hover hover:text-ink",
          isOver && !isActive && !isSelected && "bg-active text-ink",
          (isDragging || (isSelected && api?.dragged.includes(node.rel) && api.dragged.length > 1)) && "opacity-40",
        )}
        style={{ paddingLeft }}
        onClick={(event) => {
          api?.setFocusRel(node.rel);
          if (api?.pick(node.rel, { toggle: modKey(event), range: event.shiftKey })) return;
          if (isFolder) {
            toggleExpanded(node.rel);
          } else {
            setView({ type: "note", note: vaultNote(node.rel) });
          }
        }}
        onDoubleClick={(event) => {
          if (!isFolder || isRenaming || modKey(event) || event.shiftKey) return;
          event.stopPropagation();
          api?.focusFolder(node.rel);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          // A row outside the selection gets its own menu, and the selection goes.
          if (!isSelected) api?.clearSelection();
          api?.openMenu({ x: event.clientX, y: event.clientY }, node);
        }}
        onFocus={() => api?.setFocusRel(node.rel)}
        onKeyDown={(event) => {
          if (isRenaming) return;
          const treeRoot = event.currentTarget.closest('[role="tree"]');
          const items = Array.from(
            treeRoot?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [],
          );
          const index = items.indexOf(event.currentTarget);
          const focusAt = (next: number) => {
            const item = items[next];
            if (!item) return;
            event.preventDefault();
            item.focus();
          };

          if ((event.key === "ArrowDown" || event.key === "ArrowUp") && event.shiftKey) {
            // ⇧↑ / ⇧↓ grow the selection from where it started.
            const next = event.key === "ArrowDown" ? Math.min(index + 1, items.length - 1) : Math.max(index - 1, 0);
            const rel = items[next]?.dataset.rel;
            if (rel) {
              if (!api?.selected.size) api?.pick(node.rel, { toggle: true, range: false });
              api?.pick(rel, { toggle: false, range: true });
            }
            focusAt(next);
          } else if (event.key === "ArrowDown") {
            focusAt(Math.min(index + 1, items.length - 1));
          } else if (event.key === "ArrowUp") {
            focusAt(Math.max(index - 1, 0));
          } else if (event.key === "Home") {
            focusAt(0);
          } else if (event.key === "End") {
            focusAt(items.length - 1);
          } else if (event.key === "ArrowRight" && isFolder) {
            event.preventDefault();
            if (!isOpen) toggleExpanded(node.rel);
            else focusAt(index + 1);
          } else if (event.key === "ArrowLeft") {
            event.preventDefault();
            if (isFolder && isOpen) {
              toggleExpanded(node.rel);
            } else {
              const parent = parentDir(node.rel);
              const parentItem = items.find(
                (item) => item.dataset.rel === parent,
              );
              parentItem?.focus();
            }
          } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (isFolder) toggleExpanded(node.rel);
            else setView({ type: "note", note: vaultNote(node.rel) });
          } else if (event.key === "F2") {
            event.preventDefault();
            api?.setRenaming(node.rel);
          } else if (event.key === "Escape" && api?.selected.size) {
            event.preventDefault();
            api.clearSelection();
          } else if ((event.key === "Backspace" && modKey(event)) || (event.key === "Delete" && !isMac())) {
            // ⌘⌫ (Delete on Windows), as in Finder and Explorer: to the Trash.
            event.preventDefault();
            api?.trashSelection(node.rel);
          }
        }}
        data-rel={node.rel}
      >
        {isActive && !isSelected && (
          <motion.span
            layoutId="ornata-tree-active"
            transition={SPRING_LAYOUT}
            className="pointer-events-none absolute inset-0 rounded-md bg-active"
          />
        )}

        <div className="relative z-10 flex min-w-0 flex-1 items-center">
          {isFolder && (
            <span
              className={cx(
                "mr-1 grid h-[14px] w-[14px] shrink-0 place-items-center transition-colors duration-100",
                isSelected ? "text-invert-ink" : isActiveAncestor ? "text-muted" : "text-faint",
              )}
            >
              <IconChevronRight
                size={12}
                stroke={2.1}
                className={cx("transition-transform duration-150", isOpen && "rotate-90")}
              />
            </span>
          )}

          {isRenaming ? (
            <RenameInput node={node} />
          ) : (
            <EntryTitle
              name={node.name}
              className={cx(isFolder && "font-medium", isActive && !isSelected && "font-medium")}
              prefixClassName={isSelected ? "text-invert-ink/65" : undefined}
            />
          )}

          {!isRenaming && (
            <div className="ml-auto flex shrink-0 items-center pl-1.5">
              {/* Quiet resting signal (hidden on hover when quick actions take the slot) */}
              <div
                className={cx(
                  "flex items-center gap-1",
                  showHoverActions && "group-hover:hidden",
                )}
              >
                {!isFolder && (
                  <AgentTouch
                    rel={node.rel}
                    className={cx(isSelected && "text-invert-ink/70")}
                  />
                )}
                {pendingReview && (
                  <ReviewDot rel={node.rel} folder={isFolder} selected={isSelected} />
                )}
                {project && (
                  <button
                    type="button"
                    aria-label={t("projects.showTasks")}
                    title={t("projects.showTasks")}
                    onClick={(event) => {
                      event.stopPropagation();
                      useProjects.getState().open(node.rel);
                    }}
                    className={cx(
                      "grid h-5 w-5 shrink-0 place-items-center rounded transition-colors duration-100",
                      isSelected ? "text-invert-ink/70" : "text-faint hover:bg-hover hover:text-ink",
                    )}
                  >
                    <IconLayoutKanban size={13} stroke={1.75} />
                  </button>
                )}
                {isFolder && !isOpen && !project && !pendingReview && noteCount > 0 && (
                  <span
                    className={cx(
                      "pr-0.5 font-mono text-[10.5px] tabular-nums",
                      isSelected ? "text-invert-ink/65" : "text-faint/80",
                    )}
                  >
                    {noteCount}
                  </span>
                )}
              </div>

              {/* Hover quick actions */}
              {showHoverActions && (
                <div className="hidden items-center gap-0.5 group-hover:flex">
                  {isFolder ? (
                    <>
                      {project && (
                        <button
                          type="button"
                          aria-label={t("projects.showTasks")}
                          title={t("projects.showTasks")}
                          onClick={(event) => {
                            event.stopPropagation();
                            useProjects.getState().open(node.rel);
                          }}
                          className="grid h-5 w-5 place-items-center rounded text-faint transition-colors duration-100 hover:bg-active hover:text-ink"
                        >
                          <IconLayoutKanban size={12.5} stroke={1.75} />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={t("common.newNote")}
                        title={t("common.newNote")}
                        onClick={(event) => {
                          event.stopPropagation();
                          void createNote(node.rel);
                        }}
                        className="grid h-5 w-5 place-items-center rounded text-faint transition-colors duration-100 hover:bg-active hover:text-ink"
                      >
                        <IconPlus size={12.5} stroke={2} />
                      </button>
                      <button
                        type="button"
                        aria-label={t("tree.focusFolder")}
                        title={t("tree.focusFolder")}
                        onClick={(event) => {
                          event.stopPropagation();
                          api?.focusFolder(node.rel);
                        }}
                        className="grid h-5 w-5 place-items-center rounded text-faint transition-colors duration-100 hover:bg-active hover:text-ink"
                      >
                        <IconFocus2 size={12.5} stroke={1.85} />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      aria-label={t("split.openAside")}
                      title={t("split.openAside")}
                      onClick={(event) => {
                        event.stopPropagation();
                        openRelAside(node.rel);
                      }}
                      className="grid h-5 w-5 place-items-center rounded text-faint transition-colors duration-100 hover:bg-active hover:text-ink"
                    >
                      <IconLayoutSidebarRight size={12.5} stroke={1.85} />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {isFolder && isOpen && (
          <motion.div
            role="group"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="relative overflow-hidden"
          >
            <span
              aria-hidden="true"
              className={cx(
                "pointer-events-none absolute bottom-1.5 top-1 w-px transition-colors duration-200",
                isActiveAncestor ? "bg-ink/30" : "bg-line-soft",
              )}
              style={{ left: railLeft }}
            />
            {sortChildren(node.children ?? [], api?.treeSort ?? "name").map((child) => (
              <Row key={child.rel} node={child} depth={depth + 1} />
            ))}
            {node.children?.length === 0 && (
              <p
                className="py-0.5 text-[12px] italic text-faint"
                style={{ paddingLeft: indentPx + 18 + 14 }}
              >
                {t("common.empty")}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/**
 * A note an agent changed that you haven't opened since (`stores/review.ts`),
 * or a folder holding one: a small dot on the right.
 */
function ReviewDot({ rel, folder, selected }: { rel: string; folder: boolean; selected: boolean }) {
  const t = useT();
  const pending = useReview((s) =>
    folder ? Object.keys(s.pending).some((p) => p.startsWith(`${rel}/`)) : s.pending[rel] ?? null,
  );
  if (!pending) return null;
  const label = pending === true ? t("review.folder") : t("review.note", { who: pending.agent });
  return (
    <span
      title={label}
      aria-label={label}
      className={cx("size-1.5 shrink-0 rounded-full", selected ? "bg-invert-ink/80" : "bg-ink/60")}
    />
  );
}

function RenameInput({ node }: { node: TreeNode }) {
  const api = useContext(TreeContext);
  const renameEntry = useVault((s) => s.renameEntry);
  const inputRef = useRef<HTMLInputElement>(null);
  const submitted = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const submit = () => {
    if (submitted.current) return;
    submitted.current = true;
    const value = inputRef.current?.value.trim();
    api?.setRenaming(null);
    if (value && value !== node.name) renameEntry(node.rel, value);
  };

  return (
    <input
      ref={inputRef}
      defaultValue={node.name}
      className="w-full min-w-0 rounded-sm bg-bg px-1 text-[13px] text-ink outline-none ring-1 ring-line"
      onClick={(event) => event.stopPropagation()}
      onBlur={submit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") submit();
        if (event.key === "Escape") {
          submitted.current = true;
          api?.setRenaming(null);
        }
      }}
    />
  );
}
