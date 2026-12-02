import { useEffect } from "react";
import { create } from "zustand";
import { actionOf, eventRel, newerThan, updatePresence, type AgentEvent, type Presence } from "@/lib/agentActivity";
import { vaultNote } from "@/lib/noteRef";
import { useReview } from "@/stores/review";
import { useVault } from "@/stores/vault";
import { ipc } from "@/lib/ipc";

/**
 * What agents are doing, live: the newest event from the vault's agent log
 * (`agent_activity.rs`), polled by byte offset so a look reads only the
 * lines added since the last one. Only while an agent is connected and the
 * window is visible; the first look of a vault just finds the end.
 */
/** How long a note counts as one an agent is working on after its last touch. */
export const TOUCH_MS = 60_000;

export interface Touch {
  agent: string;
  at: number;
  /** It changed the note (else it read it). */
  edit: boolean;
}

const FOLLOW_KEY = "ornata:followAgents";

function loadFollow(): boolean {
  try {
    return localStorage.getItem(FOLLOW_KEY) === "1";
  } catch {
    return false;
  }
}

function touches(before: Record<string, Touch>, events: AgentEvent[], now: number): Record<string, Touch> {
  const out: Record<string, Touch> = {};
  for (const [rel, touch] of Object.entries(before)) if (now - touch.at < TOUCH_MS) out[rel] = touch;
  for (const event of events) {
    const rel = eventRel(event);
    const action = actionOf(event);
    if (!rel || action === "refused" || action === "delete" || now - event.at >= TOUCH_MS) continue;
    out[rel] = { agent: event.agent, at: event.at, edit: action === "edit" || action === "move" };
  }
  return out;
}

interface AgentActivityState {
  root: string;
  /** Byte offset of the next look; -1 until the first one. */
  offset: number;
  /** Time of the newest event seen. */
  since: number;
  latest: AgentEvent | null;
  /** Each agent's newest state (`presentAgents` says who is still here). */
  presence: Record<string, Presence>;
  /** Notes agents read or changed in the last `TOUCH_MS`, by rel. */
  touched: Record<string, Touch>;
  /** Open each note an agent edits, as it edits it. Remembered on this machine. */
  follow: boolean;
  setFollow: (on: boolean) => void;
  /** Forget touches that have run out. */
  prune: () => void;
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
  touched: {},
  follow: loadFollow(),
  setFollow: (follow) => {
    set({ follow });
    try {
      localStorage.setItem(FOLLOW_KEY, follow ? "1" : "0");
    } catch {
      // Not remembered; it still applies now.
    }
  },
  prune: () => {
    const { touched } = get();
    const next = touches(touched, [], Date.now());
    if (Object.keys(next).length !== Object.keys(touched).length) set({ touched: next });
  },
  seq: 0,
  windowOpen: false,
  setWindowOpen: (windowOpen) => set({ windowOpen }),

  poll: async (root) => {
    if (root !== get().root) set({ root, offset: -1, since: 0, latest: null, presence: {}, touched: {} });
    const { offset } = get();
    try {
      const tail = await ipc.agentActivityTail(Math.max(0, offset));
      if (get().root !== root) return;
      if (offset < 0) {
        const last = tail.events[tail.events.length - 1];
        // An agent at work when the app looked first is shown at once.
        const recent = tail.events.slice(-200);
        set({
          offset: tail.offset,
          since: last ? last.at : Date.now(),
          presence: updatePresence({}, recent),
          touched: touches({}, recent, Date.now()),
        });
        return;
      }
      const fresh = newerThan(tail.events, get().since);
      const newest = fresh[fresh.length - 1];
      set({
        offset: tail.offset,
        ...(newest
          ? {
              since: newest.at,
              latest: newest,
              seq: get().seq + 1,
              presence: updatePresence(get().presence, fresh),
              touched: touches(get().touched, fresh, Date.now()),
            }
          : {}),
      });
      // New writes wait for a look — except in the note you have in front of you.
      const writes = fresh.flatMap((event) => (event.kind === "write" ? [event] : []));
      useReview.getState().noteWrites(writes);
      const vaultView = useVault.getState().view;
      const inFront = vaultView?.type === "note" && vaultView.note.kind === "vault" ? vaultView.note.rel : null;
      if (inFront && writes.some((write) => write.rel === inFront)) useReview.getState().markSeen(inFront);

      // Following: the note the agent just changed comes up.
      const edited = writes[writes.length - 1];
      if (get().follow && edited?.kind === "write") {
        const vault = useVault.getState();
        const shown = vault.view?.type === "note" && vault.view.note.kind === "vault" ? vault.view.note.rel : null;
        if (shown !== edited.rel) {
          vault.expandTo(edited.rel);
          vault.setView({ type: "note", note: vaultNote(edited.rel) });
        }
      }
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
