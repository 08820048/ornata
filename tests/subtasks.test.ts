import { describe, expect, test } from "bun:test";
import { subtaskProgress } from "@/lib/subtasks";
import type { Issue, IssueStatus } from "@/lib/types";

let line = 0;
const task = (depth: number, status: IssueStatus = "todo", rel = "a.md"): Issue => ({
  rel,
  line: line++,
  text: "",
  title: "",
  status,
  priority: null,
  due: null,
  tags: [],
  agent: null,
  doneBy: null,
  created: null,
  closed: null,
  notes: [],
  depth,
});

describe("subtaskProgress", () => {
  test("counts every level under a task, without canceled ones", () => {
    const parent = task(0);
    const child = task(1, "done");
    const grandchild = task(2, "done");
    const list = [parent, child, grandchild, task(1), task(1, "canceled"), task(0)];
    const progress = subtaskProgress(list);
    expect(progress.get(`a.md:${parent.line}`)).toEqual({ done: 2, total: 3 });
    expect(progress.get(`a.md:${child.line}`)).toEqual({ done: 1, total: 1 });
    expect(progress.size).toBe(2);
  });

  test("a task in the next note is not a subtask", () => {
    const a = task(0, "todo", "a.md");
    const b = task(1, "done", "b.md");
    expect(subtaskProgress([a, b]).size).toBe(0);
  });
});
