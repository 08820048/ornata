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
  type Modifier,
} from "@dnd-kit/core";
import { IconFileText, IconFolder } from "@tabler/icons-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { canMoveInto } from "@/lib/tree";
import type { TreeNode } from "@/lib/types";
import { cx } from "@/lib/utils";
import { useVault } from "@/stores/vault";

/**
 * Dragging cards in the library tab to move them, as in the file tree
 * (@dnd-kit with pointer events; native HTML5 drag doesn't reach the page
 * in Tauri). A card dropped on a folder card goes into it, on a breadcrumb
 * into that folder, on the grid's empty space into the folder shown.
 * Resting on a folder springs it open (as in Finder), so a card can be
 * carried down several levels; Esc then comes back to where the drag began.
 *
 * What is being dragged reaches the cards through a context of its own that
 * changes only when a drag starts or ends: dnd-kit's public context changes
 * on every pointer move, and the cards are too heavy to redraw that often.
 */

const HERE = "library:here";
/** How long the pointer rests on a folder before it opens. */
const SPRING_MS = 700;

/**
 * The chip follows the pointer just below and right of it, wherever on the
 * (large) card the drag began.
 */
const atPointer: Modifier = ({ activatorEvent, activeNodeRect, transform }) => {
  if (!activeNodeRect || !(activatorEvent && "clientX" in activatorEvent)) return transform;
  const { clientX, clientY } = activatorEvent as PointerEvent;
  return {
    ...transform,
    x: transform.x + clientX - activeNodeRect.left + 10,
    y: transform.y + clientY - activeNodeRect.top + 10,
  };
};

const DraggedRel = createContext<string | null>(null);

/** Folders and breadcrumbs win over the empty space they sit in. */
const collide: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const targets = hits.filter((hit) => hit.id !== HERE);
  return targets.length > 0 ? targets : hits;
};

export function LibraryDnd({
  dir,
  onEnter,
  children,
}: {
  /** The folder shown. */
  dir: string;
  /** Show another folder (a spring-loaded one, or back after a cancel). */
  onEnter: (rel: string) => void;
  children: React.ReactNode;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const [dragging, setDragging] = useState<TreeNode | null>(null);
  const startDir = useRef(dir);
  const spring = useRef<{ id: string; timer: number } | null>(null);

  const stopSpring = useCallback(() => {
    if (spring.current) window.clearTimeout(spring.current.timer);
    spring.current = null;
  }, []);
  useEffect(() => stopSpring, [stopSpring]);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collide}
      onDragStart={({ active }) => {
        startDir.current = dir;
        setDragging((active.data.current?.node as TreeNode | undefined) ?? null);
      }}
      onDragOver={({ over }) => {
        const id = over ? String(over.id) : null;
        if (spring.current?.id === id) return;
        stopSpring();
        const enter = over?.data.current?.enter as string | undefined;
        if (!id || enter === undefined) return;
        spring.current = {
          id,
          timer: window.setTimeout(() => {
            spring.current = null;
            onEnter(enter);
          }, SPRING_MS),
        };
      }}
      onDragCancel={() => {
        stopSpring();
        setDragging(null);
        if (dir !== startDir.current) onEnter(startDir.current);
      }}
      onDragEnd={({ active, over }) => {
        stopSpring();
        setDragging(null);
        const to = over?.data.current?.dir;
        const rel = String(active.id);
        if (typeof to === "string" && canMoveInto(rel, to)) void useVault.getState().moveEntry(rel, to);
      }}
    >
      <DraggedRel.Provider value={dragging?.rel ?? null}>
        <HereDrop dir={dir}>{children}</HereDrop>
      </DraggedRel.Provider>
      <DragOverlay dropAnimation={null} modifiers={[atPointer]}>{dragging ? <DragChip node={dragging} /> : null}</DragOverlay>
    </DndContext>
  );
}

/** The empty space of the grid: a drop there moves into the folder shown. */
function HereDrop({ dir, children }: { dir: string; children: React.ReactNode }) {
  const dragged = useContext(DraggedRel);
  const { setNodeRef } = useDroppable({
    id: HERE,
    disabled: dragged === null || !canMoveInto(dragged, dir),
    data: { dir },
  });
  return (
    <div ref={setNodeRef} className="min-h-full">
      {children}
    </div>
  );
}

/** A card: draggable, and a folder also takes drops (and springs open). */
export function useCardDnd(node: TreeNode, disabled: boolean) {
  const dragged = useContext(DraggedRel);
  const folder = node.kind === "folder";
  const drag = useDraggable({ id: node.rel, disabled, data: { node } });
  const drop = useDroppable({
    id: `into:${node.rel}`,
    disabled: !folder || dragged === null || !canMoveInto(dragged, node.rel),
    data: { dir: node.rel, enter: node.rel },
  });
  const { setNodeRef: setDragRef } = drag;
  const { setNodeRef: setDropRef } = drop;
  const ref = useCallback(
    (element: HTMLElement | null) => {
      setDragRef(element);
      setDropRef(element);
    },
    [setDragRef, setDropRef],
  );
  return { ref, listeners: drag.listeners, dragging: drag.isDragging, over: drop.isOver };
}

/** A breadcrumb as a drop target: moves the card up to that folder. */
export function useCrumbDrop(rel: string) {
  const dragged = useContext(DraggedRel);
  const { setNodeRef, isOver } = useDroppable({
    id: `crumb:${rel}`,
    disabled: dragged === null || !canMoveInto(dragged, rel),
    data: { dir: rel },
  });
  return { ref: setNodeRef, over: isOver };
}

function DragChip({ node }: { node: TreeNode }) {
  const isFolder = node.kind === "folder";
  const Icon = isFolder ? IconFolder : IconFileText;
  return (
    <div className="flex h-[30px] w-max max-w-[240px] -rotate-2 items-center rounded-md border border-line bg-panel px-2.5 text-[13px] text-ink shadow-lg shadow-black/10">
      <Icon size={14} stroke={1.75} className="mr-2 shrink-0 text-faint" />
      <span className={cx("truncate", isFolder && "font-medium")}>{node.name}</span>
    </div>
  );
}
