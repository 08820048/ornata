/**
 * Agents' events from `.ornata/agent-log.jsonl` (`agent_log.rs`), as the
 * status bar and the activity window show them. Pure, for tests.
 */
export type AgentEvent =
  | { kind: "claim"; at: number; agent: string; rel: string; title: string }
  | { kind: "write"; at: number; agent: string; rel: string; before: number | null }
  | { kind: "call"; at: number; agent: string; tool: string; rel: string | null; ok: boolean }
  /** What the agent says it is doing (`set_status`); empty when it is done. */
  | { kind: "status"; at: number; agent: string; text: string };

export type AgentAction = "read" | "look" | "edit" | "claim" | "move" | "delete" | "show" | "refused" | "status" | "other";

const READS = new Set(["read_note", "read_section", "get_outline", "get_backlinks", "get_daily_note"]);
const LOOKS = new Set(["search_notes", "list_notes", "list_tasks", "list_projects", "list_issues", "next_issue", "vault_info"]);
const MOVES = new Set(["rename_note", "move_note"]);

export function actionOf(event: AgentEvent): AgentAction {
  if (event.kind === "claim") return "claim";
  if (event.kind === "write") return "edit";
  if (event.kind === "status") return "status";
  if (!event.ok) return "refused";
  if (READS.has(event.tool)) return "read";
  if (LOOKS.has(event.tool)) return "look";
  if (MOVES.has(event.tool)) return "move";
  if (event.tool === "delete_note") return "delete";
  if (event.tool === "open_in_app") return "show";
  if (event.tool === "create_folder") return "edit";
  return "other";
}

/** A note's name as the status bar shows it. */
export function noteName(rel: string): string {
  return rel.replace(/\.md$/i, "").split("/").pop() ?? rel;
}

/** Events newer than `since` (the poll's last one), oldest first. */
export function newerThan(events: AgentEvent[], since: number): AgentEvent[] {
  return events.filter((event) => event.at > since);
}

/** The note an event names, if any. */
export function eventRel(event: AgentEvent): string | null {
  return event.kind === "status" ? null : event.rel;
}

/** How long an agent counts as here after its last event: longer while it has said what it is doing. */
export const PRESENT_MS = 20_000;
export const PRESENT_WITH_STATUS_MS = 60_000;

export interface Presence {
  agent: string;
  /** What it last said it is doing, unless it said it was done. */
  status: string | null;
  last: AgentEvent;
}

/** Each agent's newest state, from `events` (oldest first) on top of `before`. */
export function updatePresence(before: Record<string, Presence>, events: AgentEvent[]): Record<string, Presence> {
  const out = { ...before };
  for (const event of events) {
    const status = event.kind === "status" ? event.text.trim() || null : (out[event.agent]?.status ?? null);
    out[event.agent] = { agent: event.agent, status, last: event };
  }
  return out;
}

/** The agents still here at `now`, the most recently active first. */
export function presentAgents(presence: Record<string, Presence>, now: number): Presence[] {
  return Object.values(presence)
    .filter((p) => now - p.last.at < (p.status ? PRESENT_WITH_STATUS_MS : PRESENT_MS))
    .sort((a, b) => b.last.at - a.last.at);
}

/** A quiet stretch this long starts a new segment. */
const SEGMENT_GAP_MS = 15 * 60_000;

/** One agent's run of work: under one status, or between pauses. */
export interface Segment {
  agent: string;
  /** What it said it was doing; null when it didn't say. */
  status: string | null;
  start: number;
  end: number;
  /** Newest first; status events themselves are left out. */
  events: AgentEvent[];
}

/**
 * The activity window's grouping (after Doop's task list — the idea only):
 * each `set_status` starts a segment of that agent's work, an empty one or a
 * long pause ends it. `events` newest first; segments come out newest first.
 */
export function segments(events: AgentEvent[]): Segment[] {
  const done: Segment[] = [];
  const open = new Map<string, Segment>();
  const close = (agent: string) => {
    const segment = open.get(agent);
    if (segment && segment.events.length + (segment.status ? 1 : 0) > 0) done.push(segment);
    open.delete(agent);
  };
  for (const event of [...events].reverse()) {
    const current = open.get(event.agent);
    if (current && event.at - current.end > SEGMENT_GAP_MS) close(event.agent);
    if (event.kind === "status") {
      close(event.agent);
      const text = event.text.trim();
      if (text) open.set(event.agent, { agent: event.agent, status: text, start: event.at, end: event.at, events: [] });
      continue;
    }
    const segment = open.get(event.agent) ?? { agent: event.agent, status: null, start: event.at, end: event.at, events: [] };
    segment.end = event.at;
    segment.events.unshift(event);
    open.set(event.agent, segment);
  }
  for (const agent of [...open.keys()]) close(agent);
  return done.sort((a, b) => b.end - a.end);
}
