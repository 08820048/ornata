import { create } from "zustand";
import { ipc } from "@/lib/ipc";
import type { SearchResults } from "@/lib/types";
import { track } from "@/lib/usage";
import { useUi } from "@/stores/ui";

/** Wait this long after the last keystroke before searching. */
const DEBOUNCE_MS = 180;

/**
 * The search panel (`components/search/SearchPanel.tsx`), shown in the
 * sidebar in place of the file tree. The query and filters stay when it is
 * closed, so reopening it shows the last search again.
 */
interface SearchState {
  open: boolean;
  query: string;
  /** Only notes in this folder (rel) or below; null = everywhere. */
  folder: string | null;
  /** Only notes with this tag; null = any. */
  tag: string | null;
  results: SearchResults | null;
  loading: boolean;
  error: string | null;
  /** Bumped to ask the panel to focus and select its input. */
  focusNonce: number;
  /** Open the panel (with `query`, if given) and focus its input. */
  show: (query?: string) => void;
  close: () => void;
  setQuery: (query: string) => void;
  setFolder: (folder: string | null) => void;
  setTag: (tag: string | null) => void;
  /** Search again now (after the notes changed on disk). */
  refresh: () => void;
  /** Forget everything and load `root`'s saved searches (another vault was opened). */
  reset: (root: string) => void;
  /** Searches kept for this vault, newest first. */
  saved: SavedSearch[];
  /** Keep the current search, or let it go if it is kept already. */
  toggleSaved: () => void;
  removeSaved: (search: SavedSearch) => void;
  /** Run a kept search. */
  apply: (search: SavedSearch) => void;
}

export interface SavedSearch {
  query: string;
  folder: string | null;
  tag: string | null;
}

export const sameSearch = (a: SavedSearch, b: SavedSearch) =>
  a.query.trim() === b.query.trim() && a.folder === b.folder && a.tag === b.tag;

const savedKey = (root: string) => `ornata:savedSearches:${root}`;
let savedRoot = "";

function loadSaved(root: string): SavedSearch[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(savedKey(root)) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((s): s is SavedSearch => !!s && typeof s.query === "string")
      : [];
  } catch {
    return [];
  }
}

function storeSaved(saved: SavedSearch[]) {
  if (!savedRoot) return;
  try {
    localStorage.setItem(savedKey(savedRoot), JSON.stringify(saved));
  } catch {
    // Storage unavailable: kept for this session only.
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Only the latest request may land; an older one answering late is dropped. */
let latest = 0;

export const useSearch = create<SearchState>((set, get) => {
  const run = async () => {
    const { query, folder, tag } = get();
    const id = ++latest;
    if (!query.trim() && !folder && !tag) {
      set({ results: null, loading: false, error: null });
      return;
    }
    set({ loading: true });
    try {
      const results = await ipc.searchVault(query, folder, tag);
      if (id === latest) set({ results, loading: false, error: null });
    } catch (err) {
      if (id === latest) set({ loading: false, error: err instanceof Error ? err.message : String(err) });
    }
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), DEBOUNCE_MS);
  };

  return {
    open: false,
    query: "",
    folder: null,
    tag: null,
    results: null,
    loading: false,
    error: null,
    focusNonce: 0,
    show: (query) => {
      if (!get().open) track("search_panel");
      // The panel lives in the sidebar: bring it out (and leave focus mode, as ⌘\ does).
      if (useUi.getState().focusMode) useUi.getState().toggleFocusMode();
      if (useUi.getState().sidebarHidden) useUi.getState().toggleSidebar();
      set({ open: true, focusNonce: get().focusNonce + 1 });
      if (query !== undefined && query !== get().query) {
        set({ query });
        clearTimeout(timer);
        void run();
      }
    },
    close: () => set({ open: false }),
    setQuery: (query) => {
      set({ query });
      schedule();
    },
    setFolder: (folder) => {
      set({ folder });
      void run();
    },
    setTag: (tag) => {
      set({ tag });
      void run();
    },
    refresh: () => {
      if (get().open && get().results) void run();
    },
    reset: (root) => {
      clearTimeout(timer);
      latest++;
      savedRoot = root;
      set({ open: false, query: "", folder: null, tag: null, results: null, loading: false, error: null, saved: root ? loadSaved(root) : [] });
    },
    saved: [],
    toggleSaved: () => {
      const { query, folder, tag, saved } = get();
      const current = { query: query.trim(), folder, tag };
      if (!current.query && !folder && !tag) return;
      const next = saved.some((s) => sameSearch(s, current))
        ? saved.filter((s) => !sameSearch(s, current))
        : [current, ...saved];
      set({ saved: next });
      storeSaved(next);
    },
    removeSaved: (search) => {
      const next = get().saved.filter((s) => !sameSearch(s, search));
      set({ saved: next });
      storeSaved(next);
    },
    apply: (search) => {
      set({ query: search.query, folder: search.folder, tag: search.tag });
      clearTimeout(timer);
      void run();
    },
  };
});
