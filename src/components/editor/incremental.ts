import type { Node as PMNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { type Decoration, DecorationSet } from "@tiptap/pm/view";

/**
 * Keeping a plugin's decorations up to date without rescanning the whole note
 * on every keystroke. A keystroke changes one top-level block; everything
 * else only moves. So: map the old set through the transaction, take out
 * what lay in the blocks it touched, and build those blocks again. In a long
 * note this is the difference between work that grows with the note and work
 * that grows with the paragraph (tests/perf/editor-bench.test.ts).
 *
 * `build` must only look inside the range it is given, and what it finds
 * there must not depend on other blocks.
 */

/** The top-level blocks of `tr.doc` that `tr` changed, as merged ranges. */
export function touchedBlocks(tr: Transaction): Array<[number, number]> {
  const doc = tr.doc;
  const ranges: Array<[number, number]> = [];
  tr.mapping.maps.forEach((map, index) => {
    const rest = tr.mapping.slice(index + 1);
    map.forEach((_oldFrom, _oldTo, newFrom, newTo) => {
      const from = Math.max(0, Math.min(doc.content.size, rest.map(newFrom, -1)));
      const to = Math.max(from, Math.min(doc.content.size, rest.map(newTo, 1)));
      const $from = doc.resolve(from);
      const $to = doc.resolve(to);
      ranges.push([$from.depth > 0 ? $from.before(1) : from, $to.depth > 0 ? $to.after(1) : to]);
    });
  });
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);
  }
  return merged;
}

/** Decorations of `set` that lie inside `[from, to]` (not ones that only touch it). */
export function inside(set: DecorationSet, from: number, to: number): Decoration[] {
  return set.find(from, to).filter((d) => d.from >= from && d.to <= to && (d.from !== d.to || (d.from > from && d.from < to)));
}

/** `old` brought up to `tr.doc`, rebuilt only in the blocks `tr` touched. */
export function patchDecorations(
  old: DecorationSet,
  tr: Transaction,
  build: (doc: PMNode, from: number, to: number) => Decoration[],
): DecorationSet {
  if (!tr.docChanged) return old;
  let set = old.map(tr.mapping, tr.doc);
  for (const [from, to] of touchedBlocks(tr)) {
    set = set.remove(inside(set, from, to)).add(tr.doc, build(tr.doc, from, to));
  }
  return set;
}

/** The same set built from scratch, for the first state and for checks. */
export function fullDecorations(
  doc: PMNode,
  build: (doc: PMNode, from: number, to: number) => Decoration[],
): DecorationSet {
  return DecorationSet.create(doc, build(doc, 0, doc.content.size));
}
