import { debounce } from "@/lib/utils";
import { GRAPH_TAB, LIBRARY_TAB, PROJECTS_TAB, externalNote, noteKey, noteTitle, sameTab, tabOfView, vaultNote, viewOfTab } from "@/lib/noteRef";
import { restorePanes } from "@/lib/paneSession";
import { toast } from "sonner";
import { ipc } from "@/lib/ipc";
import { crashedNotes } from "@/lib/openGuard";
import { flattenNotes } from "@/lib/tree";
import type { NoteRef, TabRef, TreeSort, View } from "@/lib/types";
import { t } from "@/stores/locale";
import { useTabs } from "@/stores/tabs";
import { useVault } from "@/stores/vault";

/**
 * Per-vault UI session (open tabs, active view) persisted to
 * localStorage — the Tauri webview keeps it across restarts. Scoped by vault
 * root so switching vaults restores that vault's own layout.
 */
interface Session {
  tabs: TabRef[];
  view: View | null;
  treeSort?: TreeSort;
  /** The split layout (panes, widths) and every pane's own history. */
  panes?: { split: unknown; solo: unknown };
}

const storageKey = (root: string) => `ornata:session:${root}`;
const legacyStorageKey = (root: string) => `markd:session:${root}`;

function writeSession(root: string) {
  const vault = useVault.getState();
  if (!root || vault.status !== "ready") return;
  const { tabs, split, solo } = useTabs.getState();
  const data: Session = {
    tabs,
    view: vault.view,
    treeSort: vault.treeSort,
    panes: { split, solo },
  };
  try {
    localStorage.setItem(storageKey(root), JSON.stringify(data));
  } catch {
    // storage full / unavailable — non-fatal, layout just won't persist
  }
}

const saveSession = debounce(() => writeSession(useVault.getState().root), 250);

/** Reapply a vault's saved session. Call once the vault + tree are loaded. */
function parseNoteRef(value: unknown): NoteRef | null {
  if (typeof value === "string") return vaultNote(value);
  if (!value || typeof value !== "object") return null;
  const note = value as Record<string, unknown>;
  if (note.kind === "vault" && typeof note.rel === "string") {
    return vaultNote(note.rel);
  }
  if (note.kind === "external" && typeof note.path === "string") {
    return externalNote(note.path);
  }
  return null;
}

function parseTab(value: unknown): TabRef | null {
  const kind = value && typeof value === "object" ? (value as { kind?: unknown }).kind : null;
  if (kind === "graph") return GRAPH_TAB;
  if (kind === "projects") return PROJECTS_TAB;
  if (kind === "library") return LIBRARY_TAB;
  return parseNoteRef(value);
}

function parseView(value: unknown): View | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (raw.type === "graph") return { type: "graph" };
  if (raw.type === "projects") return { type: "projects" };
  if (raw.type === "library") return { type: "library" };
  if (raw.type === "note") {
    // Migrate pre-NoteRef sessions whose note view stored `rel` directly.
    const note = parseNoteRef(raw.note ?? raw.rel);
    return note ? { type: "note", note } : null;
  }
  return null;
}

/**
 * 0.16.0 had a tray that kept tabs set aside (`ornata:tray:<root>`); it was
 * removed as a near-twin of pinned notes. Whatever was on it comes back once
 * as tabs, in the places they had, and the stored tray goes.
 */
function takeTray(root: string): { note: unknown; index: number }[] {
  const key = `ornata:tray:${root}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return [];
    localStorage.removeItem(key);
    const items: unknown = JSON.parse(raw);
    if (!Array.isArray(items)) return [];
    return items
      .filter((item): item is { note: unknown; index: number } => !!item && typeof item.index === "number")
      .sort((a, b) => a.index - b.index);
  } catch {
    return [];
  }
}

export async function restoreSession(root: string) {
  if (!root) return;
  const tray = takeTray(root);
  // Notes the last run went down while opening stay closed this time.
  const crashed = await crashedNotes(root);
  let data: Session | null = null;
  try {
    const raw =
      localStorage.getItem(storageKey(root)) ??
      localStorage.getItem(legacyStorageKey(root));
    data = raw ? (JSON.parse(raw) as Session) : null;
    if (raw && !localStorage.getItem(storageKey(root))) {
      localStorage.setItem(storageKey(root), raw);
    }
  } catch {
    data = null;
  }
  if (!data && tray.length) data = { tabs: [], view: null };
  if (!data) return;

  const vault = useVault.getState();
  const existing = new Set(flattenNotes(vault.tree).map((n) => n.rel));
  const parsedTabs = (data.tabs ?? [])
    .map(parseTab)
    .filter((tab): tab is TabRef => tab !== null);
  for (const item of tray) {
    const note = parseNoteRef(item.note);
    if (note && !parsedTabs.some((tab) => sameTab(tab, note))) {
      parsedTabs.splice(Math.min(item.index, parsedTabs.length), 0, note);
    }
  }
  const parsedView = parseView(data.view);
  const externalPaths = [
    ...parsedTabs,
    ...(parsedView?.type === "note" ? [parsedView.note] : []),
  ]
    .filter((note) => note.kind === "external")
    .map((note) => note.path);
  let authorizedExternal = new Set<string>();
  if (externalPaths.length) {
    try {
      const notes = await ipc.authorizeExternalNotes([
        ...new Set(externalPaths),
      ]);
      authorizedExternal = new Set(notes.map((note) => note.path));
    } catch {
      // Missing or no-longer-readable external files are simply not restored.
    }
  }
  const skipped = new Map<string, NoteRef>();
  const valid = (tab: TabRef) => {
    if (tab.kind === "graph" || tab.kind === "projects" || tab.kind === "library") return true;
    if (crashed.has(noteKey(tab))) {
      skipped.set(noteKey(tab), tab);
      return false;
    }
    return tab.kind === "vault" ? existing.has(tab.rel) : authorizedExternal.has(tab.path);
  };
  // Drop tabs whose notes were deleted since last session.
  const tabs = parsedTabs.filter(valid);
  useTabs.setState({ tabs });

  // The split and each pane's history go back before the view is set, so that
  // showing the saved view is a plain refocus and records nothing.
  const panes = restorePanes(data.panes, parseTab, valid);
  useTabs.setState({ split: panes.split, solo: panes.solo });
  for (const pane of panes.split?.panes ?? []) useTabs.getState().open(pane);
  // With a split, focus the saved view's pane (else the first one); with
  // none, show the saved view as before.
  let view: View | null = parsedView;
  if (panes.split) {
    const shown = parsedView && panes.split.panes.find((p) => sameTab(p, tabOfView(parsedView)));
    view = viewOfTab(shown ?? panes.split.panes[0]);
  }
  if (view?.type === "note") {
    if (valid(view.note)) {
      if (view.note.kind === "vault") vault.expandTo(view.note.rel);
      vault.setView(view);
    } else {
      // Active note gone — fall back to the first surviving tab, else nothing.
      vault.setView(tabs[0] ? viewOfTab(tabs[0]) : null);
    }
  } else if (view) {
    vault.setView(view);
  } else if (tabs[0]) {
    vault.setView(viewOfTab(tabs[0]));
  }
  if (data.treeSort === "name" || data.treeSort === "modified") {
    useVault.setState({ treeSort: data.treeSort });
  }
  reportSkipped([...skipped.values()]);
}

function reportSkipped(notes: NoteRef[]) {
  if (notes.length === 0) return;
  toast.warning(
    notes.length === 1
      ? t("session.leftClosed", { title: noteTitle(notes[0]) })
      : t("session.leftClosedMany", { count: notes.length }),
    { description: t("session.leftClosedHint"), duration: 10_000 },
  );
}

let started = false;
/** Wire up change → save. Idempotent; safe to call on every mount. */
export function initSessionSync() {
  if (started) return;
  started = true;
  useTabs.subscribe((s, p) => {
    if (s.tabs !== p.tabs || s.split !== p.split || s.solo !== p.solo) saveSession();
  });
  useVault.subscribe((s, p) => {
    if (s.view !== p.view || s.treeSort !== p.treeSort) saveSession();
  });
  // Flush any pending debounced save before the window goes away.
  window.addEventListener("beforeunload", () => {
    saveSession.cancel();
    writeSession(useVault.getState().root);
  });
}
