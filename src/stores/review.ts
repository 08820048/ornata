import { create } from "zustand";
import { ipc } from "@/lib/ipc";

/**
 * "For your review": notes an agent changed that you haven't opened since.
 * Per vault, on this machine (localStorage `ornata:review:<root>`): when you
 * last looked at each such note, and a baseline — writes from before the
 * vault was first opened with this are not news. The writes come from the
 * agent log when the vault opens (`agent_writes_since`; an agent on stdio may
 * have written while the app was closed) and from the live poll after that.
 */
export interface PendingReview {
  agent: string;
  at: number;
}

interface Saved {
  baseline: number;
  seen: Record<string, number>;
}

interface ReviewState {
  root: string;
  baseline: number;
  seen: Record<string, number>;
  /** Notes waiting for a look, by rel. */
  pending: Record<string, PendingReview>;
  load: (root: string) => Promise<void>;
  /** Agent writes that just came in. */
  noteWrites: (writes: { rel: string; agent: string; at: number }[]) => void;
  /** You opened the note (or it was open while the agent wrote). */
  markSeen: (rel: string) => void;
  markAllSeen: () => void;
}

const storageKey = (root: string) => `ornata:review:${root}`;

function read(root: string): Saved | null {
  try {
    const raw = localStorage.getItem(storageKey(root));
    const parsed = raw ? (JSON.parse(raw) as Partial<Saved>) : null;
    if (!parsed || typeof parsed.baseline !== "number") return null;
    return { baseline: parsed.baseline, seen: parsed.seen && typeof parsed.seen === "object" ? parsed.seen : {} };
  } catch {
    return null;
  }
}

/** Which of `writes` you haven't seen: after the baseline and after your last look at that note. */
export function unseen(
  writes: { rel: string; agent: string; at: number }[],
  baseline: number,
  seen: Record<string, number>,
  before: Record<string, PendingReview> = {},
): Record<string, PendingReview> {
  const out = { ...before };
  for (const write of writes) {
    if (write.at <= baseline || write.at <= (seen[write.rel] ?? 0)) continue;
    if (!out[write.rel] || out[write.rel].at < write.at) out[write.rel] = { agent: write.agent, at: write.at };
  }
  return out;
}

export const useReview = create<ReviewState>((set, get) => {
  const save = () => {
    const { root, baseline, seen } = get();
    if (!root) return;
    // Only notes still waiting, or looked at lately, need remembering.
    const keep = Object.fromEntries(Object.entries(seen).filter(([, at]) => Date.now() - at < 30 * 24 * 3600_000));
    try {
      localStorage.setItem(storageKey(root), JSON.stringify({ baseline, seen: keep }));
    } catch {
      // Not remembered; the dots come back next launch.
    }
  };

  return {
    root: "",
    baseline: 0,
    seen: {},
    pending: {},

    load: async (root) => {
      const saved = read(root);
      const baseline = saved?.baseline ?? Date.now();
      set({ root, baseline, seen: saved?.seen ?? {}, pending: {} });
      if (!saved) save();
      try {
        const writes = await ipc.agentWritesSince(baseline);
        if (get().root !== root) return;
        set({ pending: unseen(writes, baseline, get().seen) });
      } catch {
        // No log yet: nothing to review.
      }
    },

    noteWrites: (writes) => {
      if (!get().root || writes.length === 0) return;
      set({ pending: unseen(writes, get().baseline, get().seen, get().pending) });
    },

    markSeen: (rel) => {
      const { pending, seen } = get();
      if (!pending[rel]) return;
      const rest = { ...pending };
      delete rest[rel];
      set({ pending: rest, seen: { ...seen, [rel]: Date.now() } });
      save();
    },

    markAllSeen: () => {
      const now = Date.now();
      const seen = { ...get().seen };
      for (const rel of Object.keys(get().pending)) seen[rel] = now;
      set({ pending: {}, seen });
      save();
    },
  };
});
