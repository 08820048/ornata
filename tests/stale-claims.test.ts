import { describe, expect, test } from "bun:test";
import { STALE_AFTER_MS, issueKey, staleClaims } from "@/lib/staleClaims";
import type { Issue } from "@/lib/types";

const issue = (over: Partial<Issue>): Issue => ({
  rel: "p/Tasks.md",
  line: 0,
  text: "",
  title: "t",
  status: "doing",
  priority: null,
  due: null,
  tags: [],
  agent: "claude-code",
  doneBy: null,
  created: null,
  closed: null,
  notes: [],
  depth: 0,
  ...over,
});

const now = 10 * STALE_AFTER_MS;
const old = () => now - STALE_AFTER_MS;
const fresh = () => now - 1000;

describe("staleClaims", () => {
  test("an offline agent on an untouched note is stale", () => {
    const a = issue({});
    expect(staleClaims([a], new Set(), old, now)).toEqual(new Set([issueKey(a)]));
  });

  test("an agent that is online keeps its claim", () => {
    expect(staleClaims([issue({})], new Set(["claude-code"]), old, now).size).toBe(0);
  });

  test("a note changed lately keeps the claim", () => {
    expect(staleClaims([issue({})], new Set(), fresh, now).size).toBe(0);
  });

  test("only claimed tasks in progress count, and unknown times never do", () => {
    const list = [issue({ status: "todo" }), issue({ agent: null, line: 1 }), issue({ status: "done", line: 2 })];
    expect(staleClaims(list, new Set(), old, now).size).toBe(0);
    expect(staleClaims([issue({})], new Set(), () => undefined, now).size).toBe(0);
  });
});
