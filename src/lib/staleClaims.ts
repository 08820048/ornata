import type { Issue } from "@/lib/types";

/** How long a claimed task's note must sit untouched before the claim counts as left behind. */
export const STALE_AFTER_MS = 60 * 60 * 1000;

export const issueKey = (issue: Issue) => `${issue.rel}:${issue.line}`;

/**
 * Claims nobody is working on any more: tasks in progress whose `+agent` is
 * not connected (`online`, as `agents_online` spells the names) and whose
 * note has not changed for an hour. Both, because an agent between two
 * sessions is briefly offline, and a note can sit still while its agent
 * works elsewhere. A note whose time is unknown is never stale.
 */
export function staleClaims(
  issues: Issue[],
  online: ReadonlySet<string>,
  modifiedMs: (rel: string) => number | undefined,
  now: number,
): Set<string> {
  const stale = new Set<string>();
  for (const issue of issues) {
    if (issue.status !== "doing" || !issue.agent || online.has(issue.agent)) continue;
    const modified = modifiedMs(issue.rel);
    if (modified !== undefined && now - modified >= STALE_AFTER_MS) stale.add(issueKey(issue));
  }
  return stale;
}
