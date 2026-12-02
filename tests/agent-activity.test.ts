import { describe, expect, test } from "bun:test";
import { actionOf, newerThan, noteName, presentAgents, segments, updatePresence, type AgentEvent } from "../src/lib/agentActivity";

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

const MIN = 60_000;
const at = (event: AgentEvent, time: number): AgentEvent => ({ ...event, at: time });
const status = (agent: string, text: string, time: number): AgentEvent => ({ kind: "status", at: time, agent, text });

describe("presence and segments", () => {
  test("an agent is here a while after its last move, longer with a status", () => {
    let presence = updatePresence({}, [at(call("read_note"), 0)]);
    expect(presentAgents(presence, 10_000).map((p) => p.agent)).toEqual(["claude-code"]);
    expect(presentAgents(presence, 30_000)).toEqual([]);
    presence = updatePresence(presence, [status("claude-code", "Tidying notes", 40_000), at(call("read_note"), 41_000)]);
    expect(presentAgents(presence, 90_000)[0]?.status).toBe("Tidying notes");
    presence = updatePresence(presence, [status("claude-code", "", 95_000)]);
    expect(presentAgents(presence, 100_000)[0]?.status).toBeNull();
  });

  test("a status starts a segment; a pause or an empty status ends it", () => {
    const events: AgentEvent[] = [
      status("claude-code", "Tidying notes", 0),
      at(call("read_note"), 1 * MIN),
      { kind: "write", at: 2 * MIN, agent: "claude-code", rel: "a.md", before: 1 },
      status("claude-code", "", 3 * MIN),
      at(call("search_notes"), 30 * MIN),
      { kind: "write", at: 31 * MIN, agent: "codex", rel: "b.md", before: null },
    ].reverse();
    const out = segments(events);
    expect(out.map((s) => [s.agent, s.status, s.events.length])).toEqual([
      ["codex", null, 1],
      ["claude-code", null, 1],
      ["claude-code", "Tidying notes", 2],
    ]);
    expect(out[2].events[0].kind).toBe("write");
    expect(out[2].end - out[2].start).toBe(2 * MIN);
  });
});
