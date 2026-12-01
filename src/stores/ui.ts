import { create } from "zustand";
import type { Release } from "@/lib/whatsNew";
import { track } from "@/lib/usage";
import { ipc } from "@/lib/ipc";
import { broadcastSettings } from "@/lib/settingsSync";
import { readSidebarWidth, saveSidebarWidth } from "@/lib/sidebarWidth";

type SaveState = "idle" | "saving" | "error";

const SHORTCUT_BAR_KEY = "ornata.shortcutBarHidden";
const readShortcutBarHidden = () => {
  try {
    return localStorage.getItem(SHORTCUT_BAR_KEY) === "1";
  } catch {
    return false;
  }
};

/** Sidebar visibility to return to when focus mode ends. */
let restoreSidebar = false;

interface UiState {
  paletteOpen: boolean;
  mcpOpen: boolean;
  /** The palette was opened to pick a note for a new pane. */
  paletteAside: boolean;
  tasksOpen: boolean;
  tagsOpen: boolean;
  saveTemplateOpen: boolean;
  unusedAssetsOpen: boolean;
  importOpen: boolean;
  /** Release notes shown by the "What's new" dialog; null = closed. */
  whatsNew: Release[] | null;
  sidebarHidden: boolean;
  /** Dragged on the sidebar's edge (`lib/sidebarWidth.ts`). */
  sidebarWidth: number;
  /** Set the width; `save` remembers it (at the end of a drag, not every frame). */
  setSidebarWidth: (width: number, save?: boolean) => void;
  shortcutBarHidden: boolean;
  focusMode: boolean;
  /** Settings › Editor: focus mode also centres the caret's line and dims
   *  the other blocks. Loaded from the config at launch (`main.tsx`). */
  typewriterScroll: boolean;
  /** Dim every block but the one being written (`config.paragraphFocus`). */
  paragraphFocus: boolean;
  toggleParagraphFocus: () => void;
  markdownSource: boolean;
  saveState: SaveState;
  /** Status-bar slot the active note portals its cursor / history / word info into. */
  statusInfoEl: HTMLElement | null;
  setStatusInfoEl: (el: HTMLElement | null) => void;
  setMcpOpen: (open: boolean) => void;
  setPaletteOpen: (open: boolean) => void;
  /** Text the palette starts with the next time it opens (an `ornata://search` link). */
  paletteQuery: string;
  openPaletteWith: (query: string) => void;
  openPaletteAside: () => void;
  setTasksOpen: (open: boolean) => void;
  setTagsOpen: (open: boolean) => void;
  setSaveTemplateOpen: (open: boolean) => void;
  setUnusedAssetsOpen: (open: boolean) => void;
  setImportOpen: (open: boolean) => void;
  setWhatsNew: (releases: Release[] | null) => void;
  toggleSidebar: () => void;
  toggleShortcutBar: () => void;
  /** Hide the sidebar and fade the chrome; leaving restores the sidebar. */
  toggleFocusMode: () => void;
  toggleMarkdownSource: () => void;
  setSaveState: (state: SaveState) => void;
}

export const useUi = create<UiState>((set, get) => ({
  statusInfoEl: null,
  setStatusInfoEl: (statusInfoEl) => set({ statusInfoEl }),
  paletteOpen: false,
  paletteQuery: "",
  openPaletteWith: (paletteQuery) => set({ paletteQuery, paletteOpen: true, paletteAside: false }),
  paletteAside: false,
  mcpOpen: false,
  tasksOpen: false,
  tagsOpen: false,
  saveTemplateOpen: false,
  unusedAssetsOpen: false,
  importOpen: false,
  whatsNew: null,
  sidebarHidden: false,
  sidebarWidth: readSidebarWidth(),
  setSidebarWidth: (sidebarWidth, save = false) => {
    set({ sidebarWidth });
    if (save) saveSidebarWidth(sidebarWidth);
  },
  shortcutBarHidden: readShortcutBarHidden(),
  focusMode: false,
  typewriterScroll: true,
  paragraphFocus: false,
  toggleParagraphFocus: () => {
    const next = !get().paragraphFocus;
    if (next) track("paragraph_focus");
    set({ paragraphFocus: next });
    broadcastSettings({ paragraphFocus: next });
    void ipc.setParagraphFocus(next).catch(() => set({ paragraphFocus: !next }));
  },
  markdownSource: false,
  saveState: "idle",
  setMcpOpen: (mcpOpen) => set({ mcpOpen }),
  setPaletteOpen: (paletteOpen) => {
    if (paletteOpen && !get().paletteOpen) track("palette");
    set({ paletteOpen, paletteAside: false });
  },
  openPaletteAside: () => set({ paletteOpen: true, paletteAside: true }),
  setTasksOpen: (tasksOpen) => set({ tasksOpen }),
  setTagsOpen: (tagsOpen) => set({ tagsOpen }),
  setSaveTemplateOpen: (saveTemplateOpen) => set({ saveTemplateOpen }),
  setUnusedAssetsOpen: (unusedAssetsOpen) => set({ unusedAssetsOpen }),
  setImportOpen: (importOpen) => set({ importOpen }),
  setWhatsNew: (whatsNew) => set({ whatsNew }),
  toggleSidebar: () => set({ sidebarHidden: !get().sidebarHidden }),
  toggleShortcutBar: () => {
    const shortcutBarHidden = !get().shortcutBarHidden;
    try {
      localStorage.setItem(SHORTCUT_BAR_KEY, shortcutBarHidden ? "1" : "0");
    } catch {
      /* private mode: the toggle still works for this session */
    }
    set({ shortcutBarHidden });
  },
  toggleFocusMode: () => {
    const { focusMode, sidebarHidden } = get();
    if (focusMode) {
      set({ focusMode: false, sidebarHidden: restoreSidebar });
    } else {
      restoreSidebar = sidebarHidden;
      set({ focusMode: true, sidebarHidden: true });
      track("focus_mode");
    }
  },
  toggleMarkdownSource: () =>
    set({ markdownSource: !get().markdownSource }),
  setSaveState: (saveState) => set({ saveState }),
}));
