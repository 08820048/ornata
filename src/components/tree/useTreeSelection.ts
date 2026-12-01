import { useCallback, useEffect, useRef, useState } from "react";
import type { TreeNode } from "@/lib/types";
import { isMac } from "@/lib/utils";
import { useVault } from "@/stores/vault";

/**
 * The file tree's selection, for moving or trashing several entries at once:
 * ⌘-click (Ctrl elsewhere) adds or removes a row, ⇧-click takes the rows
 * between where the selection started and here, a plain click clears it.
 * Starting one counts the open note as picked, as Finder does. Entries that
 * go away leave it.
 */

export type Pick = { toggle: boolean; range: boolean };

/** The row order on screen (what ⇧ selects across). */
function visibleRels(from: Element | null): string[] {
  const tree = from?.closest('[role="tree"]');
  return Array.from(tree?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? []).map((el) => el.dataset.rel ?? "");
}

/** ⌘ on a Mac, Ctrl elsewhere. */
export const modKey = (event: { metaKey: boolean; ctrlKey: boolean }) => (isMac() ? event.metaKey : event.ctrlKey);

function findRel(nodes: TreeNode[], rel: string): boolean {
  return nodes.some((node) => node.rel === rel || (node.children ? findRel(node.children, rel) : false));
}

export function useTreeSelection(tree: TreeNode[]) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const anchor = useRef<string | null>(null);

  const clearSelection = useCallback(() => {
    setSelected((current) => (current.size === 0 ? current : new Set()));
  }, []);

  const pick = useCallback((rel: string, how: Pick) => {
    if (!how.toggle && !how.range) {
      anchor.current = rel;
      setSelected((current) => (current.size === 0 ? current : new Set()));
      return false;
    }
    const view = useVault.getState().view;
    const activeRel = view?.type === "note" && view.note.kind === "vault" ? view.note.rel : null;
    if (how.range) {
      // From where the selection started (the open note if nothing was picked) to here.
      const order = visibleRels(document.querySelector(`[role="treeitem"][data-rel="${CSS.escape(rel)}"]`));
      const from = order.indexOf(anchor.current ?? activeRel ?? rel);
      const to = order.indexOf(rel);
      if (from >= 0 && to >= 0) {
        const [a, b] = from < to ? [from, to] : [to, from];
        setSelected(new Set(order.slice(a, b + 1)));
        return true;
      }
    }
    anchor.current = rel;
    setSelected((current) => {
      // The open note counts as picked when a selection starts, as in Finder.
      const next = new Set(current.size > 0 ? current : activeRel && activeRel !== rel ? [activeRel] : []);
      if (next.has(rel)) next.delete(rel);
      else next.add(rel);
      return next;
    });
    return true;
  }, []);

  // Entries that went away (moved, trashed, renamed outside) leave the selection.
  useEffect(() => {
    setSelected((current) => {
      if (current.size === 0) return current;
      const kept = [...current].filter((rel) => findRel(tree, rel));
      return kept.length === current.size ? current : new Set(kept);
    });
  }, [tree]);

  return { selected, setSelected, pick, clearSelection };
}
