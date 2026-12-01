import { create } from "zustand";
import { sameTab, tabOfView, viewOfTab } from "@/lib/noteRef";
import { track } from "@/lib/usage";
import { dropUnder, putBack, remapTray, setAside, type TrayItem } from "@/lib/tray";
import type { NoteRef, TabRef } from "@/lib/types";
import { useTabs } from "@/stores/tabs";
import { useVault } from "@/stores/vault";

/** The tray of the open vault (`lib/tray.ts`), kept per vault in localStorage. */
interface TrayState {
  root: string;
  items: TrayItem[];
  restore: (root: string) => void;
  /** Close these note tabs and keep them on the tray. */
  setAside: (notes: NoteRef[]) => void;
  /** Reopen these (all when none are given) where their tabs were; the one put back alone is shown. */
  putBack: (items?: TrayItem[]) => void;
  remove: (note: NoteRef) => void;
  clear: () => void;
  remap: (rel: string, next: string) => void;
  dropUnder: (rel: string) => void;
}

const storageKey = (root: string) => `ornata:tray:${root}`;

function load(root: string): TrayItem[] {
  try {
    const raw = localStorage.getItem(storageKey(root));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TrayItem =>
        !!item &&
        typeof item.index === "number" &&
        ((item.note?.kind === "vault" && typeof item.note.rel === "string") ||
          (item.note?.kind === "external" && typeof item.note.path === "string")),
    );
  } catch {
    return [];
  }
}

export const useTray = create<TrayState>((set, get) => {
  const save = (items: TrayItem[]) => {
    set({ items });
    const { root } = get();
    if (!root) return;
    try {
      if (items.length) localStorage.setItem(storageKey(root), JSON.stringify(items));
      else localStorage.removeItem(storageKey(root));
    } catch {
      // Storage unavailable: the tray just won't outlive the session.
    }
  };

  return {
    root: "",
    items: [],

    restore: (root) => set({ root, items: root ? load(root) : [] }),

    setAside: (notes) => {
      if (notes.length === 0) return;
      track("tray");
      const tabs = useTabs.getState().tabs;
      save(setAside(get().items, tabs, notes));
      const closing = (tab: TabRef) => notes.some((note) => sameTab(tab, note));
      const vault = useVault.getState();
      const active = vault.view ? tabOfView(vault.view) : null;
      useTabs.getState().closeMany(notes);
      if (active && closing(active)) {
        // The nearest tab left to the right of the one shown, else the last.
        const at = tabs.findIndex((tab) => sameTab(tab, active));
        const next = tabs.slice(at + 1).find((tab) => !closing(tab)) ?? tabs.filter((tab) => !closing(tab)).pop() ?? null;
        vault.setView(next ? viewOfTab(next) : null);
      }
    },

    putBack: (items) => {
      const back = items ?? get().items;
      if (back.length === 0) return;
      useTabs.setState({ tabs: putBack(useTabs.getState().tabs, back) });
      const keys = new Set(back);
      save(get().items.filter((item) => !keys.has(item)));
      if (back.length === 1) {
        const note = back[0].note;
        if (note.kind === "vault") useVault.getState().expandTo(note.rel);
        useVault.getState().setView({ type: "note", note });
      }
    },

    remove: (note) => save(get().items.filter((item) => !sameTab(item.note, note))),
    clear: () => save([]),
    remap: (rel, next) => {
      if (get().items.length) save(remapTray(get().items, rel, next));
    },
    dropUnder: (rel) => {
      if (get().items.length) save(dropUnder(get().items, rel));
    },
  };
});
