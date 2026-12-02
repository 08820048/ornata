import { expect, mock, test } from "bun:test";

const tails: { events: unknown[]; offset: number }[] = [];
const offsets: number[] = [];
mock.module("@tauri-apps/api/core", () => ({
  invoke: async (command: string, args?: { offset?: number }) => {
    if (command !== "agent_activity_tail") return null;
    offsets.push(args?.offset ?? -1);
    return tails.shift() ?? { events: [], offset: 0 };
  },
  convertFileSrc: (path: string) => path,
}));

const read = (at: number) => ({ kind: "call", at, agent: "claude-code", tool: "read_note", rel: "a.md", ok: true });

test("the first look only finds the end; later ones bring what is new", async () => {
  const { useAgentActivity } = await import("../src/stores/agentActivity");
  const store = useAgentActivity.getState();

  tails.push({ events: [read(1), read(2)], offset: 100 });
  await store.poll("/vault");
  expect(useAgentActivity.getState().latest).toBeNull();

  tails.push({ events: [read(3)], offset: 140 });
  await store.poll("/vault");
  expect(useAgentActivity.getState().latest).toMatchObject({ at: 3 });
  expect(useAgentActivity.getState().seq).toBe(1);

  // A cut log is read again from the start: old events are not news.
  tails.push({ events: [read(2), read(3), read(4)], offset: 60 });
  await store.poll("/vault");
  expect(useAgentActivity.getState().latest).toMatchObject({ at: 4 });
  expect(offsets).toEqual([0, 100, 140]);

  // Another vault starts over.
  tails.push({ events: [read(9)], offset: 10 });
  await store.poll("/other");
  expect(useAgentActivity.getState().latest).toBeNull();
});
