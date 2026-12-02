import type { foldUnchanged } from "@/lib/diff";
import { cx } from "@/lib/utils";
import { useT } from "@/stores/locale";

/**
 * A line diff as rows (`diffLines` + `foldUnchanged` from `lib/diff.ts`):
 * removed and added lines marked, unchanged ones faint, long unchanged
 * stretches folded into a count. Used for what an agent changed.
 */
export function DiffRows({ rows }: { rows: ReturnType<typeof foldUnchanged> }) {
  const t = useT();
  return (
    <>
      {rows.map((row, index) =>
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
      )}
    </>
  );
}
