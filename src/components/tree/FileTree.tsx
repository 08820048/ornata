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
  IconFilePlus,
  IconFileText,
  IconFolder,
  IconFolderOpen,
  IconFolderPlus,
  IconLayoutSidebarRight,
  IconPencil,
  IconPin,
  IconTrash,
  IconLayoutKanban,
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
import { sortChildren } from "@/lib/tree";
import type { TreeNode, TreeSort } from "@/lib/types";
import { EASE_OUT } from "@/lib/ease";
import { openRelAside } from "@/lib/openAside";
import { vaultNote } from "@/lib/noteRef";
import { cx, parentDir } from "@/lib/utils";
import { useVault } from "@/stores/vault";
import {
  ContextMenu,
  type MenuItem,
  type MenuPosition,
} from "@/components/ui/ContextMenu";
import { ActionSwapIcon } from "@/components/motion/action-swap";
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
  setFocusRel: (rel: string) => void;
  dragging: string | null;
  openMenu: (position: MenuPosition, node: TreeNode) => void;
  treeSort: TreeSort;
}

const TreeContext = createContext<TreeApi | null>(null);

export function FileTree() {
  const t = useT();
  const tree = useVault((s) => s.tree);
  const treeSort = useVault((s) => s.treeSort);
  const moveEntry = useVault((s) => s.moveEntry);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [focusRel, setFocusRel] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [menu, setMenu] = useState<{
    position: MenuPosition;
    node: TreeNode;
  } | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const openMenu = useCallback(
    (position: MenuPosition, node: TreeNode) => setMenu({ position, node }),
    [],
  );

  const finishDrag = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    if (!over) return;
    const rel = String(active.id);
    const dir = String(over.data.current?.dir ?? "");
    if (rel === dir || dir.startsWith(`${rel}/`) || parentDir(rel) === dir) {
      return;
    }
    moveEntry(rel, dir);
  };
  const draggedNode = dragging ? findNode(tree, dragging) : null;

  useEffect(() => {
    const currentView = useVault.getState().view;
    const activeRel =
      currentView?.type === "note" && currentView.note.kind === "vault"
        ? currentView.note.rel
        : null;
    if (focusRel && findNode(tree, focusRel)) return;
    setFocusRel(activeRel && findNode(tree, activeRel) ? activeRel : tree[0]?.rel ?? null);
  }, [tree, focusRel]);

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
          dragging,
          openMenu,
          treeSort,
        }}
      >
        <TreeList tree={tree} dragging={dragging} />
        {menu && (
          <ContextMenu
            position={menu.position}
            items={menuItems(menu.node)}
            onClose={() => setMenu(null)}
          />
        )}
        <DragOverlay dropAnimation={null}>
          {draggedNode ? <DragPreview node={draggedNode} /> : null}
        </DragOverlay>
      </TreeContext.Provider>
    </DndContext>
  );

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

function findNode(nodes: TreeNode[], rel: string): TreeNode | null {
  for (const node of nodes) {
    if (node.rel === rel) return node;
    const child = node.children ? findNode(node.children, rel) : null;
    if (child) return child;
  }
  return null;
}

function DragPreview({ node }: { node: TreeNode }) {
  const isFolder = node.kind === "folder";
  return (
    <div className="flex h-[30px] w-[208px] items-center rounded-md border border-line bg-panel px-2 text-[13px] text-ink shadow-lg shadow-black/10">
      {isFolder ? (
        <IconFolder size={14} stroke={1.75} className="mr-2 text-faint" />
      ) : (
        <IconFileText size={14} stroke={1.75} className="mr-2 text-faint" />
      )}
      <span className={cx("truncate", isFolder && "font-medium")}>
        {node.name}
      </span>
    </div>
  );
}

function TreeList({
  tree,
  dragging,
}: {
  tree: TreeNode[];
  dragging: string | null;
}) {
  const t = useT();
  const treeSort = useVault((s) => s.treeSort);
  const sorted = sortChildren(tree, treeSort);
  const eligible = Boolean(dragging && parentDir(dragging) !== "");
  const { setNodeRef } = useDroppable({
    id: ROOT_DROP_ID,
    disabled: !eligible,
    data: { dir: "" },
  });

  return (
    <div
      ref={setNodeRef}
      role="tree"
      aria-label={t("tree.aria")}
      className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto px-2 pb-6 pt-1"
    >
      {sorted.map((node) => (
        <Row key={node.rel} node={node} depth={0} />
      ))}
      {tree.length === 0 && (
        <p className="px-2 pt-2 text-[12.5px] leading-relaxed text-faint">
          {t("tree.empty")}
        </p>
      )}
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

  const isFolder = node.kind === "folder";
  const isOpen = expanded.has(node.rel);
  const isActive =
    view?.type === "note" &&
    view.note.kind === "vault" &&
    view.note.rel === node.rel;
  const isRenaming = api?.renaming === node.rel;
  const targetDir = isFolder ? node.rel : parentDir(node.rel);
  const invalidTarget = Boolean(
    api?.dragging &&
      (targetDir === api.dragging || targetDir.startsWith(`${api.dragging}/`)),
  );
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

  return (
    <>
      <div
        ref={setRowRef}
        {...attributes}
        {...listeners}
        role="treeitem"
        aria-selected={isActive}
        aria-expanded={isFolder ? isOpen : undefined}
        tabIndex={api?.focusRel === node.rel ? 0 : -1}
        className={cx(
          "group relative flex h-[30px] touch-none cursor-pointer items-center rounded-md pr-1.5 text-[13px] transition-colors duration-100",
          isActive
            ? "bg-active text-ink"
            : "text-muted hover:bg-hover hover:text-ink",
          isOver && !isActive && "bg-active text-ink",
          isDragging && "opacity-40",
        )}
        style={{
          paddingLeft: 8 + depth * 15,
        }}
        onClick={() => {
          api?.setFocusRel(node.rel);
          if (isFolder) {
            toggleExpanded(node.rel);
          } else {
            setView({ type: "note", note: vaultNote(node.rel) });
          }
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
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

          if (event.key === "ArrowDown") {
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
          }
        }}
        data-rel={node.rel}
      >
        {isFolder ? (
          <ActionSwapIcon
            value={isOpen ? "open" : "closed"}
            animation="roll"
            className={cx(
              "mr-2 h-[14px] w-[14px]",
              isActive ? "text-ink" : "text-faint",
            )}
          >
            {isOpen ? (
              <IconFolderOpen size={14} stroke={1.75} />
            ) : (
              <IconFolder size={14} stroke={1.75} />
            )}
          </ActionSwapIcon>
        ) : (
          <IconFileText
            size={14}
            stroke={1.75}
            className={cx("mr-2 shrink-0", isActive ? "text-ink" : "text-faint")}
          />
        )}

        {isRenaming ? (
          <RenameInput node={node} />
        ) : (
          <span className={cx("truncate", isFolder && "font-medium")} title={node.name}>
            {node.name}
          </span>
        )}
      </div>

      <AnimatePresence initial={false}>
        {isFolder && isOpen && (
          <motion.div
            role="group"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            {sortChildren(node.children ?? [], api?.treeSort ?? "name").map((child) => (
              <Row key={child.rel} node={child} depth={depth + 1} />
            ))}
            {node.children?.length === 0 && (
              <p
                className="py-0.5 text-[12px] italic text-faint"
                style={{ paddingLeft: 26 + (depth + 1) * 14 }}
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
