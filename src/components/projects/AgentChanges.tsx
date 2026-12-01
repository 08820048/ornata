import { useEffect, useMemo, useState } from "react";
import { openNoteAt } from "@/components/editor/NoteBacklinks";
import { Modal } from "@/components/ui/Modal";
import { diffLines, foldUnchanged } from "@/lib/diff";
import { ipc } from "@/lib/ipc";
import { stampEndMs } from "@/lib/stamps";
import type { Issue, TaskChange } from "@/lib/types";
import { cx } from "@/lib/utils";
import { useT } from "@/stores/locale";
import { AgentMark } from "./issueIcons";

/**
 * What the agent that finished a task changed while it worked on it: the
 * notes it wrote between its claim and the done stamp (`agent_log.rs`), each
 * as a diff of the note before its first write and after its last. Read
 * when opened; long unchanged stretches are folded.
 */
export function AgentChanges({ issue, onClose }: { issue: Issue; onClose: () => void }) {
  const t = useT();
  const agent = issue.doneBy ?? "";
  // undefined while loading, null when the log has no claim for this task.
  const [changes, setChanges] = useState<TaskChange[] | null | undefined>(undefined);
  const [picked, setPicked] = useState(0);

  useEffect(() => {
    const closed = issue.closed ? stampEndMs(issue.closed) : null;
    if (!agent || closed === null) {
      setChanges(null);
      return;
    }
    let cancelled = false;
    ipc
      .taskChanges(agent, issue.rel, issue.title, closed)
      .then((list) => !cancelled && setChanges(list))
      .catch(() => !cancelled && setChanges(null));
    return () => {
      cancelled = true;
    };
  }, [agent, issue.rel, issue.title, issue.closed]);

  const change = changes?.[picked] ?? null;
  const rows = useMemo(() => {
    if (!change || change.before === null || change.after === null) return null;
    return foldUnchanged(diffLines(change.before, change.after));
  }, [change]);

  const counts = useMemo(
    () =>
      (changes ?? []).map((c) => {
        if (c.before === null || c.after === null) return null;
        let add = 0;
        let del = 0;
        for (const row of diffLines(c.before, c.after)) {
          if (row.kind === "add") add += 1;
          else if (row.kind === "del") del += 1;
        }
        return { add, del };
      }),
    [changes],
  );

  return (
    <Modal open onClose={onClose} className="w-[860px]" ariaLabel={t("projects.changesTitle", { name: agent })}>
      <div className="flex h-[68vh] flex-col p-5">
        <div className="flex items-center gap-2 pb-3">
          <AgentMark name={agent} size={15} />
          <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">
            {t("projects.changesTitle", { name: agent })}
          </h2>
        </div>
        <p className="truncate pb-3 text-[12px] text-muted" title={issue.title}>
          {issue.title}
        </p>
        {changes === undefined ? null : changes === null || changes.length === 0 ? (
          <p className="py-10 text-center text-[12.5px] leading-relaxed text-faint">
            {t(changes === null ? "projects.changesUnknown" : "projects.changesNone")}
          </p>
        ) : (
          <div className="flex min-h-0 flex-1 gap-4">
            <div className="flex w-52 shrink-0 flex-col gap-0.5 overflow-y-auto pr-1">
              {changes.map((c, index) => {
                const active = index === picked;
                const count = counts[index];
                return (
                  <button
                    key={c.rel}
                    type="button"
                    onClick={() => setPicked(index)}
                    onDoubleClick={() => openNoteAt(c.rel, c.rel)}
                    title={c.rel}
                    className={cx(
                      "block w-full rounded px-2.5 py-1.5 text-left transition-colors duration-100",
                      active ? "bg-invert text-invert-ink" : "text-muted hover:bg-hover",
                    )}
                  >
                    <div className="truncate text-[12.5px]">{c.rel.replace(/\.md$/i, "").split("/").pop()}</div>
                    <div className={cx("text-[10.5px] tabular-nums", active ? "text-invert-ink/70" : "text-faint")}>
                      {count ? `+${count.add} −${count.del}` : t("projects.changesPruned")}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="flex items-center justify-between pb-2">
                <span className="text-[10.5px] text-faint">− {t("projects.changesBefore")} · + {t("projects.changesAfter")}</span>
                {change && (
                  <button
                    type="button"
                    onClick={() => {
                      openNoteAt(change.rel, change.rel);
                      onClose();
                    }}
                    className="rounded border border-line px-2.5 py-1 text-[11px] font-medium text-muted transition-colors duration-100 hover:bg-hover"
                  >
                    {t("projects.changesOpen")}
                  </button>
                )}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto rounded border border-line-soft bg-sunken p-2 font-mono text-[11.5px] leading-[1.6]">
                {rows === null ? (
                  <p className="p-4 text-center font-sans text-[12px] text-faint">{t("projects.changesPruned")}</p>
                ) : (
                  rows.map((row, index) =>
                    row.kind === "skip" ? (
                      <div key={index} className="px-1 py-0.5 font-sans text-[10.5px] text-faint">
                        {t("projects.changesSkipped", { count: row.count })}
                      </div>
                    ) : (
                      <div
                        key={index}
                        className={cx(
                          "whitespace-pre-wrap break-words rounded px-1",
                          row.kind === "del" && "diff-del",
                          row.kind === "add" && "diff-add",
                          row.kind === "same" && "text-faint",
                        )}
                      >
                        {row.kind === "del" ? "− " : row.kind === "add" ? "+ " : ""}
                        {row.text === "" ? " " : row.text}
                      </div>
                    ),
                  )
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
