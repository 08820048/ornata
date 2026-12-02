import { IconListDetails } from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { openNoteAt } from "@/components/editor/NoteBacklinks";
import { AgentMark } from "@/components/projects/issueIcons";
import { eventRel, presentAgents } from "@/lib/agentActivity";
import { glide, MOTION } from "@/lib/ease";
import { isConnected } from "@/lib/mcpSetup";
import { cx } from "@/lib/utils";
import { useAgentActivity, useAgentActivityPolling } from "@/stores/agentActivity";
import { useT } from "@/stores/locale";
import { useMcp } from "@/stores/mcp";
import { useVault } from "@/stores/vault";
import { agentLabel } from "./agentLabel";

/**
 * Beside the MCP plug in the status bar, while an agent is at work (after
 * Doop's working-now strip — the idea only): what it says it is doing
 * (`set_status`), or, when it hasn't said, its last move in italics. It stays
 * while the agent is here (`presentAgents`: 20s after its last call, 60s
 * with a status) and its logo pulses on each new move. A click goes to the
 * note it last touched; the list icon opens the activity window.
 */
export function AgentPulse() {
  const t = useT();
  const reduce = useReducedMotion();
  const root = useVault((s) => s.root);
  const connected = useMcp((s) => isConnected(s.status));
  useAgentActivityPolling(root, connected);
  const presence = useAgentActivity((s) => s.presence);
  const seq = useAgentActivity((s) => s.seq);
  // Presence runs out by the clock: look again every few seconds while anyone is here.
  const [now, setNow] = useState(() => Date.now());
  const here = presentAgents(presence, now);
  const anyone = here.length > 0;
  useEffect(() => setNow(Date.now()), [seq, presence]);
  useEffect(() => {
    if (!anyone) return;
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, [anyone]);

  // Notes agents touched stop being marked a minute later, connected or not.
  const touchedAny = useAgentActivity((s) => Object.keys(s.touched).length > 0);
  useEffect(() => {
    if (!touchedAny) return;
    const timer = window.setInterval(() => useAgentActivity.getState().prune(), 5000);
    return () => window.clearInterval(timer);
  }, [touchedAny]);

  const lead = here[0];
  const rel = lead ? eventRel(lead.last) : null;
  const text = lead ? (lead.status ? t("activity.status", { who: lead.agent, text: lead.status }) : agentLabel(t, lead.last)) : "";

  return (
    <AnimatePresence>
      {lead && (
        <motion.div
          key="presence"
          initial={{ opacity: 0, x: reduce ? 0 : 6 }}
          animate={{ opacity: 1, x: 0, transition: glide(MOTION.quick) }}
          exit={{ opacity: 0, transition: glide(MOTION.normal) }}
          className="mr-1 flex min-w-0 items-center"
        >
          <button
            type="button"
            onClick={() => (rel ? openNoteAt(rel, rel) : useAgentActivity.getState().setWindowOpen(true))}
            title={rel ?? t("activity.title")}
            className="flex min-w-0 max-w-[320px] items-center gap-1.5 rounded px-1.5 text-[11px] text-muted transition-colors duration-100 hover:bg-hover hover:text-ink"
          >
            <motion.span
              key={seq}
              className="grid shrink-0"
              initial={reduce ? false : { scale: 1.35 }}
              animate={{ scale: 1, transition: { type: "spring", stiffness: 420, damping: 18 } }}
            >
              <AgentMark name={lead.agent} size={12} />
            </motion.span>
            <span className={cx("truncate", !lead.status && "italic")}>{text}</span>
            {here.length > 1 && <span className="shrink-0 tabular-nums text-faint">+{here.length - 1}</span>}
          </button>
          <button
            type="button"
            onClick={() => useAgentActivity.getState().setWindowOpen(true)}
            title={t("activity.title")}
            aria-label={t("activity.title")}
            className="grid h-5 w-5 shrink-0 place-items-center rounded text-faint transition-colors duration-100 hover:bg-hover hover:text-ink"
          >
            <IconListDetails size={12} stroke={1.75} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
