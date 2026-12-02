import { create } from "zustand";
import { toast } from "sonner";
import { ipc } from "@/lib/ipc";
import { track } from "@/lib/usage";
import type { ProjectSummary } from "@/lib/types";
import { useVault } from "@/stores/vault";

/** The tasks tab's scope for every note in the vault. */
export const ALL_NOTES = "";

/**
 * The tasks tab's scope and the project listing: which folders are projects
 * (the `.ornata-project` marker on disk is the truth; this is a cached
 * listing) and what the tab shows — every note's tasks (`ALL_NOTES`) or one
 * project's. The scope persists per vault in localStorage, like the tab
 * session.
 */
interface ProjectsState {
  root: string;
  projects: ProjectSummary[];
  /** A project's folder, or `ALL_NOTES`. */
  selected: string;
  /** An issue waiting for the user to pick its project (captured from a note outside any). */
  picker: { line: string; at: { x: number; y: number } } | null;
  /** Switch to `root`'s saved scope and reload the listing. */
  restore: (root: string) => void;
  load: () => Promise<void>;
  /** Show the tasks tab with `rel`'s tasks (`ALL_NOTES` for every note's). */
  open: (rel: string) => void;
  mark: (rel: string, on: boolean) => Promise<void>;
}

const key = (root: string) => `ornata.projects:${root}`;

function persist(state: ProjectsState) {
  if (!state.root) return;
  try {
    localStorage.setItem(
      key(state.root),
      JSON.stringify({ selected: state.selected }),
    );
  } catch {
    // Storage full or unavailable: the layout just won't be remembered.
  }
}

export const useProjects = create<ProjectsState>((set, get) => ({
  root: "",
  projects: [],
  selected: ALL_NOTES,
  picker: null,

  restore: (root) => {
    if (root === get().root) return;
    let saved: { selected?: string | null } = {};
    try {
      saved = JSON.parse(localStorage.getItem(key(root)) ?? "{}");
    } catch {
      saved = {};
    }
    set({
      root,
      projects: [],
      selected: typeof saved.selected === "string" ? saved.selected : ALL_NOTES,
    });
    void get().load();
  },

  load: async () => {
    const root = get().root;
    try {
      const projects = await ipc.listProjects();
      if (get().root !== root) return;
      const { selected } = get();
      // A renamed or unmarked project falls back to every note's tasks.
      const keep = selected === ALL_NOTES || projects.some((p) => p.rel === selected);
      set({ projects, selected: keep ? selected : ALL_NOTES });
    } catch {
      if (get().root === root) set({ projects: [] });
    }
  },

  open: (rel) => {
    // Whether projects are worth their keep: how often one is looked at on its own.
    if (rel !== ALL_NOTES) track("tasks_project");
    set({ selected: rel });
    persist(get());
    useVault.getState().setView({ type: "projects" });
  },

  mark: async (rel, on) => {
    try {
      await ipc.setProject(rel, on);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      return;
    }
    await get().load();
    if (on) get().open(rel);
  },
}));
