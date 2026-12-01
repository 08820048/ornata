import type { Issue } from "@/lib/types";

const pad = (n: number) => String(n).padStart(2, "0");

/** Now, to the minute, in local time: `2026-10-26T14:30`. */
export function stampNow(date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** `2026-10-26T14:30` → `2026-10-26 14:30`; a bare day stays a day. */
export function stampText(stamp: string): string {
  return stamp.replace("T", " ");
}

/** `2026-10-26T14:30` → `10-26`. */
export function stampDay(stamp: string): string {
  return stamp.slice(5, 10);
}

/** The date an issue's row or card shows: when it ended if it has, else when it was made. */
export function shownStamp(issue: Issue): string | null {
  const ended = issue.status === "done" || issue.status === "canceled";
  return (ended ? issue.closed : null) ?? issue.created;
}

/**
 * A stamp as local Unix millis: `2026-10-26T14:30` at that minute's end (it
 * was cut to the minute), a bare day at its last minute. `null` if unreadable.
 */
export function stampEndMs(stamp: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(stamp);
  if (!m) return null;
  const [, y, mo, d, h = "23", mi = "59"] = m;
  return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), 59, 999).getTime();
}
