import { splitOrderPrefix } from "@/lib/tree";
import { cx } from "@/lib/utils";

/**
 * Editorial title rendering: leading chapter numbers (`01 选题`) are set in
 * quiet monospace `tabular-nums` so sibling titles line up vertically without
 * altering the filename on disk.
 */
export function EntryTitle({
  name,
  className,
  prefixClassName,
}: {
  name: string;
  className?: string;
  prefixClassName?: string;
}) {
  const parts = splitOrderPrefix(name);
  if (!parts) {
    return (
      <span className={cx("min-w-0 truncate", className)} title={name}>
        {name}
      </span>
    );
  }
  return (
    <span className={cx("flex min-w-0 items-baseline gap-1.5", className)} title={name}>
      <span
        className={cx(
          "shrink-0 font-mono text-[11px] tabular-nums tracking-[-0.02em] text-faint",
          prefixClassName,
        )}
      >
        {parts.prefix}
      </span>
      <span className="min-w-0 truncate">{parts.label}</span>
    </span>
  );
}
