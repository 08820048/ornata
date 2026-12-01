/**
 * Keyboard movement over the issues of the projects tab. The view is a grid
 * of columns of issue keys — one column for the list, four for the board —
 * and the cursor is a key, so it follows a task whose status (and so column)
 * changes. Pure, for tests.
 */
export type NavMove = "up" | "down" | "left" | "right";

export function stepCursor(columns: string[][], cursor: string | null, move: NavMove): string | null {
  const first = columns.find((c) => c.length > 0)?.[0] ?? null;
  let col = -1;
  let row = -1;
  if (cursor) {
    col = columns.findIndex((c) => c.includes(cursor));
    if (col >= 0) row = columns[col].indexOf(cursor);
  }
  if (col < 0) return first;
  const column = columns[col];
  if (move === "up") return column[Math.max(0, row - 1)];
  if (move === "down") return column[Math.min(column.length - 1, row + 1)];
  // Sideways: the nearest column with cards, at the same height or its last card.
  const dir = move === "left" ? -1 : 1;
  for (let c = col + dir; c >= 0 && c < columns.length; c += dir) {
    const next = columns[c];
    if (next.length > 0) return next[Math.min(row, next.length - 1)];
  }
  return cursor;
}
