import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { AgentMark } from "@/components/projects/issueIcons";
import type { AgentEvent } from "@/lib/agentActivity";
import { glide, MOTION } from "@/lib/ease";
import { isConnected } from "@/lib/mcpSetup";
import { useAgentActivity, useAgentActivityPolling } from "@/stores/agentActivity";
import { useT } from "@/stores/locale";
import { useMcp } from "@/stores/mcp";
import { useVault } from "@/stores/vault";
import { agentLabel } from "./agentLabel";

/** How long a line stays after the agent's last move. */
const SHOW_MS = 5000;

/**
 * Beside the MCP plug in the status bar: what an agent just did — "claude-code
 * edited Weekly" — for a few seconds after each move, then gone. A click
 * opens the activity window. Looks for news only while an agent is connected.
 */
export function AgentPulse() {
  const t = useT();
  const reduce = useReducedMotion();
  const root = useVault((s) => s.root);
  const connected = useMcp((s) => isConnected(s.status));
  useAgentActivityPolling(root, connected);
  const latest = useAgentActivity((s) => s.latest);
  const seq = useAgentActivity((s) => s.seq);
  const [shown, setShown] = useState<AgentEvent | null>(null);

  useEffect(() => {
    if (!latest) return;
    setShown(latest);
    const timer = window.setTimeout(() => setShown(null), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [latest, seq]);

  return (
    <AnimatePresence>
      {shown && (
        <motion.button
          key="pulse"
          type="button"
          initial={{ opacity: 0, x: reduce ? 0 : 6 }}
          animate={{ opacity: 1, x: 0, transition: glide(MOTION.quick) }}
          exit={{ opacity: 0, transition: glide(MOTION.normal) }}
          onClick={() => useAgentActivity.getState().setWindowOpen(true)}
          title={t("activity.title")}
          className="mr-1 flex max-w-[300px] items-center gap-1.5 rounded px-1.5 text-[11px] text-muted transition-colors duration-100 hover:bg-hover hover:text-ink"
        >
          <AgentMark name={shown.agent} size={12} />
          <span className="truncate">{agentLabel(t, shown)}</span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}
