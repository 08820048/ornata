import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { openNoteAt } from "@/components/editor/NoteBacklinks";
import { ChangeDiff } from "@/components/editor/ChangeDiff";
import type { ChangeMark } from "@/components/editor/changeMarks";
import { AgentMark } from "@/components/projects/issueIcons";
import { Modal } from "@/components/ui/Modal";
import { actionOf, eventRel, noteName, segments, type AgentEvent, type Segment } from "@/lib/agentActivity";
import { ipc } from "@/lib/ipc";
import { track } from "@/lib/usage";
import { cx } from "@/lib/utils";
import { useAgentActivity } from "@/stores/agentActivity";
import { useReview } from "@/stores/review";
import { useT } from "@/stores/locale";
import { agentLabel } from "./agentLabel";

/** How many events the window reads. */
const LIMIT = 400;

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/**
 * Everything agents did in this vault through Ornata's tools, newest first:
 * by day, then by stretch of work — what the agent said it was doing
 * (`set_status`), or, when it didn't say, its first edit, in italics — with
 * how long it took, and the reads, edits, claims, moves and refused calls
 * inside. An edit opens as a diff (the history snapshot it replaced against
 * the next one); a note's name opens the note. Read from the log when opened.
 */
export function AgentActivityWindow() {
  const t = useT();
  const open = useAgentActivity((s) => s.windowOpen);
  const seq = useAgentActivity((s) => s.seq);
  const follow = useAgentActivity((s) => s.follow);
  const pending = useReview((s) => s.pending);
  const waiting = useMemo(() => Object.entries(pending).sort((a, b) => b[1].at - a[1].at), [pending]);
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
    const out: { day: string; segments: Segment[] }[] = [];
    for (const segment of segments(events ?? [])) {
      const day = new Date(segment.end).toLocaleDateString([], { month: "long", day: "numeric", weekday: "short" });
      if (out[out.length - 1]?.day !== day) out.push({ day, segments: [] });
      out[out.length - 1].segments.push(segment);
    }
    return out;
  }, [events]);

  const close = () => useAgentActivity.getState().setWindowOpen(false);

  const took = (segment: Segment) => {
    const minutes = Math.round((segment.end - segment.start) / 60_000);
    if (minutes < 1) return t("activity.moments");
    if (minutes < 60) return t("activity.minutes", { count: minutes });
    return t("activity.hours", { count: Math.floor(minutes / 60), minutes: minutes % 60 });
  };

  const title = (segment: Segment) => {
    if (segment.status) return segment.status;
    const notable = [...segment.events].reverse().find((e) => actionOf(e) === "edit" || actionOf(e) === "claim");
    return agentLabel(t, notable ?? segment.events[segment.events.length - 1]);
  };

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
      <Modal open={open} onClose={close} className="w-[660px]" ariaLabel={t("activity.title")}>
        <div className="flex max-h-[72vh] flex-col">
          <div className="flex items-center gap-3 border-b border-line-soft px-5 py-3">
            <span className="min-w-0 flex-1 text-[14px] font-semibold text-ink">{t("activity.title")}</span>
            <label className="flex shrink-0 cursor-pointer items-center gap-2 text-[12px] text-muted" title={t("activity.followHint")}>
              <input
                type="checkbox"
                checked={follow}
                onChange={(event) => useAgentActivity.getState().setFollow(event.target.checked)}
                className="accent-[var(--ink)]"
              />
              {t("activity.follow")}
            </label>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            {waiting.length > 0 && (
              <section className="mb-3 rounded-lg bg-sunken/60 px-2 py-2">
                <div className="flex items-center gap-2 px-1.5 pb-1">
                  <span className="min-w-0 flex-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted" title={t("review.hint")}>
                    {t("review.title")} · {waiting.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => useReview.getState().markAllSeen()}
                    className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-muted transition-colors duration-100 hover:bg-hover hover:text-ink"
                  >
                    {t("review.allSeen")}
                  </button>
                </div>
                <ul>
                  {waiting.map(([rel, review]) => (
                    <li key={rel}>
                      <button
                        type="button"
                        onClick={() => {
                          openNoteAt(rel, rel);
                          close();
                        }}
                        title={rel}
                        className="flex w-full items-center gap-2.5 rounded-md px-1.5 py-1 text-left text-[12.5px] text-ink transition-colors duration-100 hover:bg-hover"
                      >
                        <span className="size-1.5 shrink-0 rounded-full bg-ink/60" />
                        <span className="min-w-0 flex-1 truncate">{noteName(rel)}</span>
                        <span className="shrink-0 text-muted">
                          <AgentMark name={review.agent} size={12} />
                        </span>
                        <span className="w-10 shrink-0 text-right text-[10.5px] tabular-nums text-faint">{clock(review.at)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {events?.length === 0 && <p className="px-3 py-10 text-center text-[12.5px] text-faint">{t("activity.empty")}</p>}
            {days.map(({ day, segments }) => (
              <section key={day} className="mb-2">
                <div className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">{day}</div>
                {segments.map((segment) => (
                  <div key={`${segment.agent}-${segment.start}`} className="mb-1.5 rounded-lg px-2 py-1.5">
                    <div className="flex items-center gap-2 text-[12.5px]">
                      <span className="shrink-0 text-muted">
                        <AgentMark name={segment.agent} size={14} />
                      </span>
                      <span className="shrink-0 font-medium text-ink">{segment.agent}</span>
                      <span className={cx("min-w-0 flex-1 truncate text-ink", !segment.status && "italic text-muted")}>
                        {title(segment)}
                      </span>
                      <span className="shrink-0 text-[11px] tabular-nums text-faint">
                        {clock(segment.start)} · {took(segment)}
                      </span>
                    </div>
                    <ul className="ml-[7px] mt-1 border-l border-line-soft pl-3.5">
                      {segment.events.map((event, index) => {
                        const action = actionOf(event);
                        const rel = eventRel(event);
                        return (
                          <li
                            key={`${event.at}-${index}`}
                            className={cx(
                              "group flex items-center gap-2.5 rounded-md px-1.5 py-1 text-[12px] transition-colors duration-100 hover:bg-hover",
                              action === "refused" ? "text-faint" : "text-muted",
                            )}
                          >
                            <span className="w-10 shrink-0 text-[10.5px] tabular-nums text-faint">{clock(event.at)}</span>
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
                  </div>
                ))}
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
