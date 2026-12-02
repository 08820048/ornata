import { afterAll, beforeAll, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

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

mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => undefined, emit: async () => undefined }));
mock.module("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ label: "main" }) }));
mock.module("@tauri-apps/plugin-opener", () => ({ openUrl: async () => undefined, openPath: async () => undefined }));

beforeAll(() => GlobalRegistrator.register());
afterAll(async () => GlobalRegistrator.unregister());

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

test("notes an agent is on are marked, and with follow on its edits come up", async () => {
  const { useAgentActivity } = await import("../src/stores/agentActivity");
  const { useVault } = await import("../src/stores/vault");
  const store = useAgentActivity.getState();
  const now = Date.now();
  tails.push({ events: [], offset: 0 });
  await store.poll("/third");
  store.setFollow(true);
  tails.push({
    events: [
      { kind: "call", at: now + 1000, agent: "codex", tool: "read_note", rel: "a.md", ok: true },
      { kind: "write", at: now + 1001, agent: "codex", rel: "b.md", before: null },
    ],
    offset: 50,
  });
  await store.poll("/third");
  const touched = useAgentActivity.getState().touched;
  expect(touched["a.md"]).toMatchObject({ agent: "codex", edit: false });
  expect(touched["b.md"]).toMatchObject({ agent: "codex", edit: true });
  const view = useVault.getState().view;
  expect(view?.type === "note" && view.note.kind === "vault" && view.note.rel).toBe("b.md");
  store.setFollow(false);
});
