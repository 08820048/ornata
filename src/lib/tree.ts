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

/** Find a tree node (folder or note) by its vault-relative path. */
export function findTreeNode(nodes: TreeNode[], rel: string): TreeNode | null {
  for (const node of nodes) {
    if (node.rel === rel) return node;
    const child = node.children ? findTreeNode(node.children, rel) : null;
    if (child) return child;
  }
  return null;
}

const ORDER_PREFIX_RE = /^(\d{1,3}(?:\.\d{1,2})?)(?:[\s\-_.、]+)(.+)$/;

/**
 * Splits a leading chapter/index number off a title (`"01 选题"` → `01` + `选题`)
 * for editorial alignment without touching the real filename. Four-digit dates
 * like `2026-12-06` are left whole.
 */
export function splitOrderPrefix(name: string): { prefix: string; label: string } | null {
  const match = ORDER_PREFIX_RE.exec(name);
  if (!match) return null;
  const label = match[2].trim();
  if (!label) return null;
  return { prefix: match[1], label };
}

const noteCountCache = new WeakMap<TreeNode, number>();

/** Total notes under `node` (all nested subfolders included). */
export function countNotes(node: TreeNode): number {
  if (node.kind === "note") return 1;
  const cached = noteCountCache.get(node);
  if (cached !== undefined) return cached;
  let total = 0;
  for (const child of node.children ?? []) {
    total += countNotes(child);
  }
  noteCountCache.set(node, total);
  return total;
}

/** Breadcrumb segments leading down to folder `rel`. */
export function folderCrumbs(rel: string): Array<{ name: string; rel: string }> {
  if (!rel) return [];
  const parts = rel.split("/").filter(Boolean);
  return parts.map((name, index) => ({
    name,
    rel: parts.slice(0, index + 1).join("/"),
  }));
}

export type RecentBandKey = "today" | "week" | "month" | "earlier";

export interface RecentBand {
  band: RecentBandKey;
  notes: TreeNode[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Groups notes into Incipit-style Nearness bands by `modifiedMs` (newest first
 * inside each band). Empty bands are omitted.
 */
export function recentBands(notes: TreeNode[], now = Date.now()): RecentBand[] {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const todayCutoff = startOfToday.getTime();
  const weekCutoff = todayCutoff - 6 * DAY_MS;
  const monthCutoff = todayCutoff - 29 * DAY_MS;

  const buckets: Record<RecentBandKey, TreeNode[]> = {
    today: [],
    week: [],
    month: [],
    earlier: [],
  };

  const sorted = [...notes].sort((a, b) => b.modifiedMs - a.modifiedMs);
  for (const note of sorted) {
    if (note.modifiedMs >= todayCutoff) buckets.today.push(note);
    else if (note.modifiedMs >= weekCutoff) buckets.week.push(note);
    else if (note.modifiedMs >= monthCutoff) buckets.month.push(note);
    else buckets.earlier.push(note);
  }

  return (["today", "week", "month", "earlier"] as const)
    .filter((band) => buckets[band].length > 0)
    .map((band) => ({ band, notes: buckets[band] }));
}
