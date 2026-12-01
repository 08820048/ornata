import { noteKey, sameNote, vaultNote } from "@/lib/noteRef";
import type { NoteRef, TabRef } from "@/lib/types";

/**
 * The tray: note tabs set aside, to come back where they were (after
 * Incipit's tray — the idea only). An item remembers the place its tab had
 * in the strip; putting it back puts it there again, or at the end when the
 * strip has grown shorter. Pure, for tests.
 */
export interface TrayItem {
  note: NoteRef;
  /** Where its tab was in the strip. */
  index: number;
}

/** Set `notes` aside from `tabs`: their items, newest last; notes already on the tray move to the end. */
export function setAside(tray: TrayItem[], tabs: TabRef[], notes: NoteRef[]): TrayItem[] {
  const keys = new Set(notes.map(noteKey));
  const kept = tray.filter((item) => !keys.has(noteKey(item.note)));
  const added = notes.map((note) => ({ note, index: tabs.findIndex((tab) => tab.kind === note.kind && sameNote(tab as NoteRef, note)) }));
  return [...kept, ...added.map((item) => ({ ...item, index: Math.max(0, item.index) }))];
}

/** `tabs` with `items` back in their places, in the order they first stood; open ones are left as they are. */
export function putBack(tabs: TabRef[], items: TrayItem[]): TabRef[] {
  const next = tabs.slice();
  const ordered = items.slice().sort((a, b) => a.index - b.index);
  for (const item of ordered) {
    if (next.some((tab) => tab.kind === item.note.kind && sameNote(tab as NoteRef, item.note))) continue;
    next.splice(Math.min(item.index, next.length), 0, item.note);
  }
  return next;
}

/** Follow a rename or move of `rel` (a note or a folder). */
export function remapTray(tray: TrayItem[], rel: string, next: string): TrayItem[] {
  return tray.map((item) => {
    if (item.note.kind !== "vault") return item;
    const r = item.note.rel;
    if (r === rel) return { ...item, note: vaultNote(next) };
    if (r.startsWith(`${rel}/`)) return { ...item, note: vaultNote(next + r.slice(rel.length)) };
    return item;
  });
}

/** Without what was under `rel` (deleted). */
export function dropUnder(tray: TrayItem[], rel: string): TrayItem[] {
  return tray.filter((item) => item.note.kind !== "vault" || (item.note.rel !== rel && !item.note.rel.startsWith(`${rel}/`)));
}
