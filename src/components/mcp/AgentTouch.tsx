import { AgentMark } from "@/components/projects/issueIcons";
import { cx } from "@/lib/utils";
import { useAgentActivity } from "@/stores/agentActivity";
import { useT } from "@/stores/locale";

/**
 * The logo of the agent working on note `rel` right now (it read or changed
 * it in the last minute — `touched` in `stores/agentActivity.ts`), for the
 * file tree, the tab strip and the note's header; `withText` adds "is
 * changing this note". Nothing when no agent is on it.
 */
export function AgentTouch({ rel, withText = false, className }: { rel: string; withText?: boolean; className?: string }) {
  const t = useT();
  const touch = useAgentActivity((s) => s.touched[rel]);
  if (!touch) return null;
  const label = t(touch.edit ? "activity.touchEdit" : "activity.touchRead", { who: touch.agent });
  return (
    <span
      title={label}
      aria-label={label}
      className={cx("agent-touch flex shrink-0 items-center gap-1 text-[11px]", touch.edit ? "text-muted" : "text-faint", className)}
    >
      <AgentMark name={touch.agent} size={11} />
      {withText && <span className="truncate">{label}</span>}
    </span>
  );
}
