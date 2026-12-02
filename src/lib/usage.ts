import { ipc } from "@/lib/ipc";

/**
 * App features counted in the anonymous daily usage numbers — a name and a
 * count, never anything from a note. Must match `usage::FEATURES` in Rust,
 * which ignores any other name. Switched off in Settings › General.
 */
export type UsageEvent =
  | "view_graph"
  | "view_library"
  | "view_projects"
  | "board_view"
  | "split"
  | "focus_mode"
  | "palette"
  | "find_replace"
  | "note_history"
  | "export_pdf"
  | "export_html"
  | "export_copy"
  | "import"
  | "paragraph_focus"
  | "zoom"
  | "search_panel"
  | "issue_status"
  | "issue_priority"
  | "issue_move"
  | "issue_add"
  | "issue_capture"
  | "issue_promote"
  | "issue_brief"
  | "tasks_project"
  | "agent_activity";

export function track(event: UsageEvent): void {
  void ipc.recordUsage(event).catch(() => undefined);
}
