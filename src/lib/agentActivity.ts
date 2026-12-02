/**
 * Agents' events from `.ornata/agent-log.jsonl` (`agent_log.rs`), as the
 * status bar and the activity window show them. Pure, for tests.
 */
export type AgentEvent =
  | { kind: "claim"; at: number; agent: string; rel: string; title: string }
  | { kind: "write"; at: number; agent: string; rel: string; before: number | null }
  | { kind: "call"; at: number; agent: string; tool: string; rel: string | null; ok: boolean };

export type AgentAction = "read" | "look" | "edit" | "claim" | "move" | "delete" | "show" | "refused" | "other";

const READS = new Set(["read_note", "read_section", "get_outline", "get_backlinks", "get_daily_note"]);
const LOOKS = new Set(["search_notes", "list_notes", "list_tasks", "list_projects", "list_issues", "next_issue", "vault_info"]);
const MOVES = new Set(["rename_note", "move_note"]);

export function actionOf(event: AgentEvent): AgentAction {
  if (event.kind === "claim") return "claim";
  if (event.kind === "write") return "edit";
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
