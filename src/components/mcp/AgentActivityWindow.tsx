import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { openNoteAt } from "@/components/editor/NoteBacklinks";
import { ChangeDiff } from "@/components/editor/ChangeDiff";
import type { ChangeMark } from "@/components/editor/changeMarks";
import { AgentMark } from "@/components/projects/issueIcons";
import { Modal } from "@/components/ui/Modal";
import { actionOf, noteName, type AgentEvent } from "@/lib/agentActivity";
import { ipc } from "@/lib/ipc";
import { track } from "@/lib/usage";
import { cx } from "@/lib/utils";
import { useAgentActivity } from "@/stores/agentActivity";
import { useT } from "@/stores/locale";
import { agentLabel } from "./agentLabel";

/** How many events the window lists. */
const LIMIT = 300;

/**
 * Everything agents did in this vault through Ornata's tools, newest first,
 * by day: reads, edits, claims, moves, and calls that were refused. An edit
 * opens as a diff (the history snapshot it replaced against the next one),
 * a note's name opens the note. Read from the log when opened.
 */
export function AgentActivityWindow() {
  const t = useT();
  const open = useAgentActivity((s) => s.windowOpen);
  const seq = useAgentActivity((s) => s.seq);
  const [events, setEvents] = useState<AgentEvent[] | null>(null);
  const [diff, setDiff] = useState<ChangeMark | null>(null);

  useEffect(() => {
    if (!open) return;
    track("agent_activity");
    let live = true;
    ipc
      .agentActivity(LIMIT)
      .then((list) => live && setEvents(list))
      .catch(() => live && setEvents([]));
    return () => {
      live = false;
    };
  }, [open, seq]);

  const days = useMemo(() => {
    const out: { day: string; events: AgentEvent[] }[] = [];
    for (const event of events ?? []) {
      const day = new Date(event.at).toLocaleDateString([], { month: "long", day: "numeric", weekday: "short" });
      if (out[out.length - 1]?.day !== day) out.push({ day, events: [] });
      out[out.length - 1].events.push(event);
    }
    return out;
  }, [events]);

  const close = () => useAgentActivity.getState().setWindowOpen(false);

  const showChange = async (event: Extract<AgentEvent, { kind: "write" }>) => {
    try {
      const [before, after] = await ipc.agentWriteChange(event.rel, event.before, event.at);
      if (before === null || after === null) {
        toast(t("projects.changesPruned"));
        return;
      }
      setDiff({ rel: event.rel, by: event.agent, before, after, at: event.at });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <>
      <Modal open={open} onClose={close} className="w-[640px]" ariaLabel={t("activity.title")}>
        <div className="flex max-h-[72vh] flex-col">
          <div className="border-b border-line-soft px-5 py-3.5 text-[14px] font-semibold text-ink">{t("activity.title")}</div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            {events?.length === 0 && <p className="px-3 py-10 text-center text-[12.5px] text-faint">{t("activity.empty")}</p>}
            {days.map(({ day, events }) => (
              <section key={day} className="mb-2">
                <div className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">{day}</div>
                <ul>
                  {events.map((event, index) => {
                    const action = actionOf(event);
                    const rel = event.rel;
                    return (
                      <li
                        key={`${event.at}-${index}`}
                        className={cx(
                          "group flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[12.5px] transition-colors duration-100 hover:bg-hover",
                          action === "refused" ? "text-faint" : "text-ink",
                        )}
                      >
                        <span className="w-11 shrink-0 text-[11px] tabular-nums text-faint">
                          {new Date(event.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <span className="shrink-0 text-muted">
                          <AgentMark name={event.agent} size={13} />
                        </span>
                        <span className="min-w-0 flex-1 truncate" title={rel ?? undefined}>
                          {agentLabel(t, event)}
                        </span>
                        {event.kind === "write" && (
                          <button
                            type="button"
                            onClick={() => void showChange(event)}
                            className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-muted opacity-0 transition-[opacity,color] duration-100 hover:text-ink group-hover:opacity-100"
                          >
                            {t("activity.changes")}
                          </button>
                        )}
                        {rel && action !== "delete" && (
                          <button
                            type="button"
                            onClick={() => {
                              openNoteAt(rel, rel);
                              close();
                            }}
                            title={rel}
                            className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-muted opacity-0 transition-[opacity,color] duration-100 hover:text-ink group-hover:opacity-100"
                          >
                            {noteName(rel)}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          <p className="border-t border-line-soft px-5 py-2.5 text-[11px] leading-relaxed text-faint">{t("activity.where")}</p>
        </div>
      </Modal>
      {diff && <ChangeDiff mark={diff} onClose={() => setDiff(null)} />}
    </>
  );
}
