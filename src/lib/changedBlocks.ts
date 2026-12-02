/**
 * Which top-level blocks of a note are new or changed after its text was
 * replaced from disk (an agent's write): indices into `after` that a longest
 * common subsequence with `before` (both as each block's text) leaves out.
 * Common ends are set aside first; a middle too large to diff counts as
 * changed whole. Pure, for tests.
 */
const MAX_CELLS = 1_000_000;

export function changedBlocks(before: string[], after: string[]): number[] {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start += 1;
  let endBefore = before.length;
  let endAfter = after.length;
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
    endBefore -= 1;
    endAfter -= 1;
  }
  const old = before.slice(start, endBefore);
  const next = after.slice(start, endAfter);
  const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
  if (next.length === 0) return [];
  if (old.length === 0 || old.length * next.length > MAX_CELLS) return range(start, endAfter);

  // lcs[i][j]: common blocks of old[i..] and next[j..].
  const width = next.length + 1;
  const lcs = new Uint32Array((old.length + 1) * width);
  for (let i = old.length - 1; i >= 0; i -= 1) {
    for (let j = next.length - 1; j >= 0; j -= 1) {
      lcs[i * width + j] =
        old[i] === next[j] ? lcs[(i + 1) * width + j + 1] + 1 : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
    }
  }
  const changed: number[] = [];
  let i = 0;
  let j = 0;
  while (j < next.length) {
    if (i < old.length && old[i] === next[j]) {
      i += 1;
      j += 1;
    } else if (i < old.length && lcs[(i + 1) * width + j] >= lcs[i * width + j + 1]) {
      i += 1;
    } else {
      changed.push(start + j);
      j += 1;
    }
  }
  return changed;
}
