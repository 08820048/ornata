import type { Issue } from "@/lib/types";
import { issueKey } from "@/lib/staleClaims";

export interface Progress {
  done: number;
  total: number;
}

/**
 * Done / total of the tasks nested under each task (all levels, canceled
 * ones left out), keyed by `issueKey`; tasks with none are absent. One pass
 * with a stack over the issues in note order, as `project_issues` returns them.
 */
export function subtaskProgress(issues: Issue[]): Map<string, Progress> {
  const out = new Map<string, Progress>();
  const stack: { issue: Issue; progress: Progress }[] = [];
  for (const issue of issues) {
    while (stack.length > 0) {
      const top = stack[stack.length - 1].issue;
      if (top.rel === issue.rel && top.depth < issue.depth) break;
      stack.pop();
    }
    if (issue.status !== "canceled") {
      for (const { progress } of stack) {
        progress.total += 1;
        if (issue.status === "done") progress.done += 1;
      }
    }
    const progress = { done: 0, total: 0 };
    stack.push({ issue, progress });
    out.set(issueKey(issue), progress);
  }
  for (const [key, progress] of out) if (progress.total === 0) out.delete(key);
  return out;
}
