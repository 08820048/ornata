import { create } from "zustand";
import { parentDir } from "@/lib/utils";

export type SidebarMode = "tree" | "recent" | "review";

interface SidebarNavState {
  root: string;
  mode: SidebarMode;
  /** Folder currently focused in the sidebar (`null` = whole vault). */
  focusDir: string | null;
  /** Direction of the latest focus transition (+1 drill in, -1 step out). */
  focusDirection: 1 | -1;
  restore: (root: string) => void;
  setMode: (mode: SidebarMode) => void;
  setFocusDir: (dir: string | null) => void;
  stepUp: () => void;
}

const storageKey = (root: string) => `ornata:sidebar-nav:${root}`;

function saveFocus(root: string, focusDir: string | null) {
  if (!root) return;
  try {
    if (focusDir) localStorage.setItem(storageKey(root), JSON.stringify({ focusDir }));
    else localStorage.removeItem(storageKey(root));
  } catch {
    // Storage unavailable: focus still works for this session.
  }
}

function readFocus(root: string): string | null {
  try {
    const raw = localStorage.getItem(storageKey(root));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { focusDir?: unknown };
    return typeof parsed.focusDir === "string" && parsed.focusDir ? parsed.focusDir : null;
  } catch {
    return null;
  }
}

function depthOf(dir: string | null): number {
  return dir ? dir.split("/").filter(Boolean).length : 0;
}

export const useSidebarNav = create<SidebarNavState>((set, get) => ({
  root: "",
  mode: "tree",
  focusDir: null,
  focusDirection: 1,

  restore: (root) => {
    if (root === get().root) return;
    set({
      root,
      mode: "tree",
      focusDir: root ? readFocus(root) : null,
      focusDirection: 1,
    });
  },

  setMode: (mode) => set({ mode }),

  setFocusDir: (dir) => {
    const next = dir || null;
    const prev = get().focusDir;
    if (next === prev) return;
    const direction: 1 | -1 = depthOf(next) >= depthOf(prev) ? 1 : -1;
    set({ focusDir: next, focusDirection: direction });
    saveFocus(get().root, next);
  },

  stepUp: () => {
    const current = get().focusDir;
    if (!current) return;
    const parent = parentDir(current);
    get().setFocusDir(parent || null);
  },
}));
