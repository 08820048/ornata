import type { MessageKey } from "@/lib/i18n";
import { keyLabel } from "@/lib/utils";

const MOD = keyLabel("⌘");
const SHIFT = keyLabel("⇧");
const ALT = keyLabel("⌥");

/** Every app-level keyboard shortcut, the single source for the settings list
 *  and the bottom hint bar. Handlers live in App.tsx / usePaneDialogs.ts. */
export interface Shortcut {
  keys: string[];
  label: MessageKey;
}

export const SHORTCUTS = {
  palette: { keys: [MOD, "K"], label: "settings.shortcut.palette" },
  newNote: { keys: [MOD, "N"], label: "settings.shortcut.newNote" },
  dailyNote: { keys: [MOD, "J"], label: "settings.shortcut.dailyNote" },
  openFile: { keys: [MOD, "O"], label: "settings.shortcut.openFile" },
  find: { keys: [MOD, "F"], label: "settings.shortcut.find" },
  search: { keys: [MOD, SHIFT, "K"], label: "settings.shortcut.search" },
  back: { keys: [MOD, "["], label: "settings.shortcut.back" },
  forward: { keys: [MOD, "]"], label: "settings.shortcut.forward" },
  split: { keys: [MOD, SHIFT, "\\"], label: "settings.shortcut.split" },
  paneJump: { keys: [MOD, "1–4"], label: "settings.shortcut.paneJump" },
  paneNext: { keys: [MOD, "."], label: "settings.shortcut.paneNext" },
  moveUp: { keys: [ALT, "↑"], label: "settings.shortcut.moveUp" },
  moveDown: { keys: [ALT, "↓"], label: "settings.shortcut.moveDown" },
  sidebar: { keys: [MOD, "\\"], label: "settings.shortcut.sidebar" },
  focus: { keys: [MOD, SHIFT, "F"], label: "settings.shortcut.focus" },
  paragraphFocus: { keys: [MOD, SHIFT, "P"], label: "settings.shortcut.paragraphFocus" },
  zoom: { keys: [MOD, "= / −"], label: "settings.shortcut.zoom" },
  zoomReset: { keys: [MOD, "0"], label: "settings.shortcut.zoomReset" },
  theme: { keys: [MOD, SHIFT, "D"], label: "settings.shortcut.theme" },
  settings: { keys: [MOD, ","], label: "settings.shortcut.settings" },
  closeTab: { keys: [MOD, "W"], label: "settings.shortcut.closeTab" },
} satisfies Record<string, Shortcut>;

/** Single keys of the projects tab (`ProjectsView`), shown in the bar there. */
export const PROJECT_KEYS = {
  move: { keys: ["J", "K"], label: "projects.key.move" },
  open: { keys: ["↵"], label: "projects.key.open" },
  peek: { keys: ["Space"], label: "projects.key.peek" },
  status: { keys: ["X"], label: "projects.key.status" },
  priority: { keys: ["1–4"], label: "projects.key.priority" },
  add: { keys: ["C"], label: "projects.key.add" },
} satisfies Record<string, Shortcut>;

export type BarContext = "note" | "graph" | "projects" | "empty";

const BAR: Record<BarContext, Shortcut[]> = {
  note: [
    SHORTCUTS.palette,
    SHORTCUTS.newNote,
    SHORTCUTS.dailyNote,
    SHORTCUTS.find,
    SHORTCUTS.back,
    SHORTCUTS.sidebar,
    SHORTCUTS.closeTab,
  ],
  graph: [
    SHORTCUTS.palette,
    SHORTCUTS.newNote,
    SHORTCUTS.back,
    SHORTCUTS.sidebar,
    SHORTCUTS.closeTab,
  ],
  projects: [
    PROJECT_KEYS.move,
    PROJECT_KEYS.open,
    PROJECT_KEYS.peek,
    PROJECT_KEYS.status,
    PROJECT_KEYS.priority,
    PROJECT_KEYS.add,
    SHORTCUTS.palette,
    SHORTCUTS.sidebar,
  ],
  empty: [SHORTCUTS.palette, SHORTCUTS.newNote, SHORTCUTS.dailyNote, SHORTCUTS.openFile],
};

export function barShortcuts(context: BarContext): Shortcut[] {
  return BAR[context];
}
