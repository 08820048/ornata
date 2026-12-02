import { actionOf, noteName, type AgentEvent } from "@/lib/agentActivity";
import type { t as translate } from "@/stores/locale";

/** One event as a line: "claude-code edited Weekly". */
export function agentLabel(t: typeof translate, event: AgentEvent): string {
  const action = actionOf(event);
  const who = event.agent;
  const tool = event.kind === "call" ? event.tool : "";
  const note = event.kind === "claim" ? event.title : event.rel ? noteName(event.rel) : tool;
  return t(`activity.${action}`, { who, note, tool });
}
