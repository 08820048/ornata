import type { TreeNode, TreeSort } from "@/lib/types";
import { relIsUnder } from "@/lib/noteRef";
import { parentDir } from "@/lib/utils";

/**
 * Modified-time ordering for one tree layer: notes by mtime descending,
 * folders keeping the backend's name order. Name mode returns the input
 * untouched — the backend already sorts it and locale re-sorting would
 * visually reshuffle non-ASCII names.
 */
export function sortChildren(nodes: TreeNode[], mode: TreeSort): TreeNode[] {
  if (mode === "name") return nodes;
  const folders = nodes.filter((node) => node.kind === "folder");
  const notes = nodes
    .filter((node) => node.kind === "note")
    .sort((a, b) => b.modifiedMs - a.modifiedMs);
  return [...folders, ...notes];
}

/** Depth-first list of every note in the tree (folders skipped). */
export function flattenNotes(tree: TreeNode[], out: TreeNode[] = []) {
  for (const node of tree) {
    if (node.kind === "note") out.push(node);
    if (node.children) flattenNotes(node.children, out);
  }
  return out;
}

/**
 * The entries a batch action really acts on: a selection with a folder and
 * something inside it is just the folder (moving or trashing the folder
 * takes the rest along). Kept in path order, duplicates dropped.
 */
export function topLevelRels(rels: Iterable<string>): string[] {
  const sorted = [...new Set(rels)].sort();
  return sorted.filter((rel) => !sorted.some((other) => other !== rel && relIsUnder(rel, other)));
}

/** Whether `rel` can be moved into the folder `dir`: not where it is, not into itself. */
export function canMoveInto(rel: string, dir: string): boolean {
  return parentDir(rel) !== dir && !relIsUnder(dir, rel);
}
