import type { Icon as TablerIcon } from "@tabler/icons-react";
import { createContext, useContext } from "react";
import { motion } from "motion/react";
import { SPRING_LAYOUT } from "@/lib/ease";
import { cx } from "@/lib/utils";

/**
 * The settings window's building blocks, in the grouped-card layout: a page
 * title, then groups — a caption over one card whose rows are split by
 * hairlines. Search narrows to rows: with a query, a row shows when its
 * label, hint or keywords match it (or its group's title does), and a group
 * or page left without rows is hidden by CSS (`.settings-group`,
 * `.settings-page` in styles.css).
 */
const SearchQuery = createContext("");
const GroupMatches = createContext(false);

export const SettingsSearch = SearchQuery.Provider;

function matches(query: string, ...texts: Array<string | undefined>) {
  return texts.some((text) => text?.toLowerCase().includes(query));
}

function useShown(...texts: Array<string | undefined>) {
  const query = useContext(SearchQuery);
  const group = useContext(GroupMatches);
  return !query || group || matches(query, ...texts);
}

export function SettingsPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="settings-page">
      <h1 className="px-1 text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink">{title}</h1>
      <div className="mt-6 space-y-7">{children}</div>
    </div>
  );
}

/** A caption over a card of rows. `keywords`: extra search terms (both languages). */
export function SettingGroup({
  title,
  hint,
  keywords,
  children,
}: {
  title: string;
  hint?: string;
  keywords?: string;
  children: React.ReactNode;
}) {
  const query = useContext(SearchQuery);
  return (
    <section className="settings-group">
      <h2 className="px-1 text-[12px] font-semibold leading-4 text-muted">{title}</h2>
      {hint && <p className="mt-1 px-1 text-[11.5px] leading-4 text-faint">{hint}</p>}
      <GroupMatches.Provider value={!!query && matches(query, title, hint, keywords)}>
        <div className="mt-2 divide-y divide-line-soft overflow-hidden rounded-xl bg-bg shadow-[var(--code-shadow)]">
          {children}
        </div>
      </GroupMatches.Provider>
    </section>
  );
}

/** One setting: label and hint on the left, its control on the right. */
export function SettingRow({
  label,
  hint,
  keywords,
  children,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  keywords?: string;
  children?: React.ReactNode;
}) {
  const shown = useShown(
    typeof label === "string" ? label : undefined,
    typeof hint === "string" ? hint : undefined,
    keywords,
  );
  if (!shown) return null;
  return (
    <div data-setting-row className="flex min-h-[52px] items-center justify-between gap-6 px-4 py-3">
      <div className="min-w-0">
        <div className="text-[13px] leading-[18px] text-ink">{label}</div>
        {hint && <div className="mt-0.5 text-[12px] leading-[17px] text-muted">{hint}</div>}
      </div>
      {children !== undefined && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  );
}

/** Free content in a card (a picker, a command box), found in search by `label`. */
export function SettingBlock({
  label,
  keywords,
  className,
  children,
}: {
  label: string;
  keywords?: string;
  className?: string;
  children: React.ReactNode;
}) {
  if (!useShown(label, keywords)) return null;
  return (
    <div data-setting-row className={cx("px-4 py-3.5", className)}>
      {children}
    </div>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: TablerIcon;
}

/** Inverted-pill segmented control (the app's signature active style). */
export function Segmented<T extends string>({
  id,
  value,
  options,
  onChange,
  ariaLabel,
  className,
}: {
  id: string;
  value: T;
  options: Array<SegmentOption<T>>;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cx("grid h-9 rounded-[10px] bg-sunken p-0.5", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cx(
              "relative isolate flex items-center justify-center gap-1.5 rounded-md px-3 text-[12px] font-medium transition-colors duration-100",
              active ? "text-invert-ink" : "text-muted hover:text-ink",
            )}
          >
            {active && (
              <motion.span
                layoutId={id}
                initial={false}
                transition={SPRING_LAYOUT}
                className="segment-active absolute inset-0 -z-10 rounded-md bg-invert"
              />
            )}
            {Icon && <Icon size={13} stroke={1.75} />}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Minimal toggle switch. */
export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative h-6 w-11 rounded-full p-1 transition-[background-color,transform] duration-150 active:scale-[0.96]",
        checked ? "bg-invert" : "bg-sunken",
      )}
    >
      <motion.span
        animate={{ x: checked ? 20 : 0 }}
        transition={SPRING_LAYOUT}
        className={cx(
          "block size-4 rounded-full",
          checked ? "bg-invert-ink" : "bg-muted",
        )}
      />
    </button>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-grid h-5 min-w-5 place-items-center rounded border border-line bg-bg px-1 font-mono text-[10.5px] text-muted">
      {children}
    </kbd>
  );
}
