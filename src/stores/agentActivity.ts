import { useEffect } from "react";
import { create } from "zustand";
import { newerThan, updatePresence, type AgentEvent, type Presence } from "@/lib/agentActivity";
import { ipc } from "@/lib/ipc";

/**
 * What agents are doing, live: the newest event from the vault's agent log
 * (`agent_activity.rs`), polled by byte offset so a look reads only the
 * lines added since the last one. Only while an agent is connected and the
 * window is visible; the first look of a vault just finds the end.
 */
interface AgentActivityState {
  root: string;
  /** Byte offset of the next look; -1 until the first one. */
  offset: number;
  /** Time of the newest event seen. */
  since: number;
  latest: AgentEvent | null;
  /** Each agent's newest state (`presentAgents` says who is still here). */
  presence: Record<string, Presence>;
  /** Bumped per new event, so the same event twice still shows twice. */
  seq: number;
  windowOpen: boolean;
  setWindowOpen: (open: boolean) => void;
  poll: (root: string) => Promise<void>;
}

export const useAgentActivity = create<AgentActivityState>((set, get) => ({
  root: "",
  offset: -1,
  since: 0,
  latest: null,
  presence: {},
  seq: 0,
  windowOpen: false,
  setWindowOpen: (windowOpen) => set({ windowOpen }),

  poll: async (root) => {
    if (root !== get().root) set({ root, offset: -1, since: 0, latest: null, presence: {} });
    const { offset } = get();
    try {
      const tail = await ipc.agentActivityTail(Math.max(0, offset));
      if (get().root !== root) return;
      if (offset < 0) {
        const last = tail.events[tail.events.length - 1];
        // An agent at work when the app looked first is shown at once.
        set({ offset: tail.offset, since: last ? last.at : Date.now(), presence: updatePresence({}, tail.events.slice(-200)) });
        return;
      }
      const fresh = newerThan(tail.events, get().since);
      const newest = fresh[fresh.length - 1];
      set({
        offset: tail.offset,
        ...(newest
          ? { since: newest.at, latest: newest, seq: get().seq + 1, presence: updatePresence(get().presence, fresh) }
          : {}),
      });
    } catch {
      // No vault, or the log can't be read: try again on the next look.
    }
  },
}));

/** Look every `intervalMs` while `enabled` and the window can be seen. */
export function useAgentActivityPolling(root: string, enabled: boolean, intervalMs = 2000) {
  useEffect(() => {
    if (!enabled || !root) return;
    const look = () => {
      if (document.visibilityState === "visible") void useAgentActivity.getState().poll(root);
    };
    look();
    const timer = window.setInterval(look, intervalMs);
    return () => window.clearInterval(timer);
  }, [root, enabled, intervalMs]);
}
