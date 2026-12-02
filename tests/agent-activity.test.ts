import { describe, expect, test } from "bun:test";
import { actionOf, newerThan, noteName, type AgentEvent } from "../src/lib/agentActivity";

const call = (tool: string, ok = true): AgentEvent => ({ kind: "call", at: 1, agent: "claude-code", tool, rel: "a/b.md", ok });

describe("agent activity", () => {
  test("each event reads as one action", () => {
    expect(actionOf(call("read_note"))).toBe("read");
    expect(actionOf(call("search_notes"))).toBe("look");
    expect(actionOf(call("move_note"))).toBe("move");
    expect(actionOf(call("delete_note"))).toBe("delete");
    expect(actionOf(call("open_in_app"))).toBe("show");
    expect(actionOf(call("update_note", false))).toBe("refused");
    expect(actionOf({ kind: "write", at: 1, agent: "x", rel: "a.md", before: null })).toBe("edit");
    expect(actionOf({ kind: "claim", at: 1, agent: "x", rel: "a.md", title: "Ship" })).toBe("claim");
  });

  test("names and new events", () => {
    expect(noteName("Projects/Plan/Week 1.md")).toBe("Week 1");
    const events = [1, 2, 3].map((at) => ({ ...call("read_note"), at }));
    expect(newerThan(events, 2).map((e) => e.at)).toEqual([3]);
  });
});
