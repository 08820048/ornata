import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

process.env.NODE_ENV = "development";

const calls: Array<{ query: string; folder: string | null; tag: string | null }> = [];
const lines = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    line: i + 2,
    parts: [
      { text: "fix the ", hit: false },
      { text: "build", hit: true },
    ],
    reveal: `fix the build ${i}`,
  }));

// Module mocks are shared by every test file in the run (and the first
// import wins), so the two calls the panel makes are stubbed on `ipc` itself.
mock.module("@tauri-apps/api/core", () => ({ invoke: async () => null, convertFileSrc: (path: string) => path }));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => undefined, emit: async () => undefined }));
mock.module("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ label: "main" }) }));
mock.module("@tauri-apps/plugin-opener", () => ({ openUrl: async () => undefined, openPath: async () => undefined }));

let React: typeof import("react");
let act: typeof import("react").act;
let createRoot: typeof import("react-dom/client").createRoot;
let SearchPanel: typeof import("../src/components/search/SearchPanel").SearchPanel;
let useSearch: typeof import("../src/stores/search").useSearch;
let useTabs: typeof import("../src/stores/tabs").useTabs;
let useVault: typeof import("../src/stores/vault").useVault;
let ipc: typeof import("../src/lib/ipc").ipc;
const original: Partial<typeof import("../src/lib/ipc").ipc> = {};

beforeAll(async () => {
  GlobalRegistrator.register();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  React = await import("react");
  act = React.act;
  ({ createRoot } = await import("react-dom/client"));
  ({ SearchPanel } = await import("../src/components/search/SearchPanel"));
  ({ useSearch } = await import("../src/stores/search"));
  ({ useTabs } = await import("../src/stores/tabs"));
  ({ useVault } = await import("../src/stores/vault"));
  ({ ipc } = await import("../src/lib/ipc"));
  original.searchVault = ipc.searchVault;
  original.listTags = ipc.listTags;
  ipc.searchVault = async (query, folder, tag) => {
    calls.push({ query, folder, tag });
    return {
      notes: [
        { rel: "work/Plan.md", title: "Plan", titleMatch: false, lines: lines(7), more: 2 },
        { rel: "Build.md", title: "Build", titleMatch: true, lines: [], more: 0 },
      ],
      totalLines: 9,
      totalNotes: 2,
    };
  };
  ipc.listTags = async () => [{ tag: "urgent", count: 3 }];
});
afterAll(async () => {
  // Leave the shared stores as other test files expect them.
  Object.assign(ipc, original);
  useSearch.getState().reset();
  useTabs.getState().clear();
  useVault.setState({ view: null });
  await GlobalRegistrator.unregister();
});

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

describe("search panel", () => {
  test("lists lines by note, folds long lists, and opens a line where it is", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(SearchPanel)));
    await act(async () => useSearch.getState().show("build"));
    await settle();

    expect(calls.at(-1)).toEqual({ query: "build", folder: null, tag: null });
    expect(container.textContent).toContain("Plan");
    expect(container.textContent).toContain("work");
    // Five of seven lines shown; the two hidden plus the two past the cap are counted.
    expect(container.querySelectorAll("mark")).toHaveLength(5);
    const more = Array.from(container.querySelectorAll("button")).find((b) => /4/.test(b.textContent ?? "") && !b.disabled);
    expect(more).toBeDefined();
    await act(async () => more?.click());
    expect(container.querySelectorAll("mark")).toHaveLength(7);

    // Clicking a line opens the note and asks its pane to reveal that line.
    const line = container.querySelectorAll("mark")[1].closest("button");
    await act(async () => line?.click());
    const view = useVault.getState().view;
    expect(view?.type === "note" && view.note.kind === "vault" ? view.note.rel : null).toBe("work/Plan.md");
    expect(useTabs.getState().revealReq?.text).toBe("fix the build 1");

    // A filter searches again at once with it.
    const select = container.querySelectorAll("select")[1] as HTMLSelectElement;
    await act(async () => {
      select.value = "urgent";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
    expect(calls.at(-1)).toEqual({ query: "build", folder: null, tag: "urgent" });

    await act(async () => root.unmount());
  });
});
