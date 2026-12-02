import { useMemo } from "react";
import { AgentMark } from "@/components/projects/issueIcons";
import { DiffRows } from "@/components/ui/DiffRows";
import { Modal } from "@/components/ui/Modal";
import { diffLines, foldUnchanged } from "@/lib/diff";
import { useT } from "@/stores/locale";
import type { ChangeMark } from "./changeMarks";

/** An agent's change to the open note, from its mark's logo: before and after, as a diff. */
export function ChangeDiff({ mark, onClose }: { mark: ChangeMark; onClose: () => void }) {
  const t = useT();
  const who = mark.by ?? t("save.someone");
  const rows = useMemo(() => foldUnchanged(diffLines(mark.before, mark.after)), [mark]);
  const time = new Date(mark.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return (
    <Modal open onClose={onClose} className="w-[760px]" ariaLabel={t("changes.title", { who })}>
      <div className="flex max-h-[70vh] flex-col p-5">
        <div className="flex items-center gap-2 pb-3">
          {mark.by && <AgentMark name={mark.by} size={15} />}
          <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{t("changes.title", { who })}</h2>
          <span className="shrink-0 text-[11.5px] tabular-nums text-faint">{time}</span>
        </div>
        <p className="pb-2 text-[10.5px] text-faint">
          − {t("projects.changesBefore")} · + {t("changes.after")}
        </p>
        <div className="min-h-0 flex-1 overflow-y-auto rounded border border-line-soft bg-sunken p-2 font-mono text-[11.5px] leading-[1.6]">
          <DiffRows rows={rows} />
        </div>
      </div>
    </Modal>
  );
}
