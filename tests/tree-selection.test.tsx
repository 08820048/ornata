import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { canMoveInto, topLevelRels } from "../src/lib/tree";

process.env.NODE_ENV = "development";

mock.module("@tauri-apps/api/core", () => ({ convertFileSrc: (p: string) => p, invoke: async () => null }));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => undefined, emit: async () => undefined }));
mock.module("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ label: "main" }) }));
mock.module("@tauri-apps/plugin-opener", () => ({ openUrl: async () => undefined, openPath: async () => undefined }));

type Ipc = typeof import("../src/lib/ipc").ipc;
let React: typeof import("react");
let createRoot: typeof import("react-dom/client").createRoot;
let FileTree: typeof import("../src/components/tree/FileTree").FileTree;
let useVault: typeof import("../src/stores/vault").useVault;
let useTabs: typeof import("../src/stores/tabs").useTabs;
let ipc: Ipc;
const original: Partial<Ipc> = {};
const calls: string[] = [];

const TREE = [
  {
    name: "work",
    rel: "work",
    kind: "folder" as const,
    modifiedMs: 0,
    children: [
      { name: "a", rel: "work/a.md", kind: "note" as const, modifiedMs: 0 },
      { name: "b", rel: "work/b.md", kind: "note" as const, modifiedMs: 0 },
    ],
  },
  { name: "c", rel: "c.md", kind: "note" as const, modifiedMs: 0 },
  { name: "d", rel: "d.md", kind: "note" as const, modifiedMs: 0 },
];

beforeAll(async () => {
  GlobalRegistrator.register();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  React = await import("react");
  ({ createRoot } = await import("react-dom/client"));
  ({ FileTree } = await import("../src/components/tree/FileTree"));
  ({ useVault } = await import("../src/stores/vault"));
  ({ useTabs } = await import("../src/stores/tabs"));
  ({ ipc } = await import("../src/lib/ipc"));
  for (const key of ["moveEntry", "deleteEntry", "loadTree"] as const) {
    (original as Record<string, unknown>)[key] = ipc[key];
  }
  ipc.moveEntry = async (rel, dir) => {
    calls.push(`move ${rel} -> ${dir}`);
    return { next: `${dir ? `${dir}/` : ""}${rel.split("/").pop()}`, rewrites: [], files: [] } as never;
  };
  ipc.deleteEntry = async (rel) => {
    calls.push(`trash ${rel}`);
  };
  ipc.loadTree = (async () => TREE) as never;
});
afterAll(async () => {
  Object.assign(ipc, original);
  useTabs.getState().clear();
  useVault.setState({ view: null, tree: [] });
  await GlobalRegistrator.unregister();
});

describe("batch helpers", () => {
  test("a folder and what is inside it are just the folder", () => {
    expect(topLevelRels(["work/a.md", "work", "c.md", "c.md"])).toEqual(["c.md", "work"]);
    expect(topLevelRels(["work/a.md", "workshop/x.md"])).toEqual(["work/a.md", "workshop/x.md"]);
  });

  test("nothing moves where it already is, or into itself", () => {
    expect(canMoveInto("work/a.md", "work")).toBe(false);
    expect(canMoveInto("work", "work/sub")).toBe(false);
    expect(canMoveInto("c.md", "work")).toBe(true);
    expect(canMoveInto("work/a.md", "")).toBe(true);
  });
});

describe("selecting in the tree", () => {
  test("⌘-click and ⇧-click select; the menu acts on the whole selection", async () => {
    const { act } = React;
    useVault.setState({ status: "ready", tree: TREE, expanded: new Set(["work"]), view: null });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(FileTree)));
    const row = (rel: string) => container.querySelector<HTMLElement>(`[data-rel="${rel}"]`)!;
    const click = (rel: string, init: MouseEventInit = {}) =>
      act(async () => {
        row(rel).dispatchEvent(new MouseEvent("click", { bubbles: true, ...init }));
      });
    const selected = () =>
      Array.from(container.querySelectorAll<HTMLElement>('[role="treeitem"][aria-selected="true"]')).map((el) => el.dataset.rel);
    const mod = navigator.platform.includes("Mac") ? { metaKey: true } : { ctrlKey: true };

    await click("work/a.md", mod);
    await click("c.md", mod);
    expect(selected()).toEqual(["work/a.md", "c.md"]);
    // A modifier click opens nothing.
    expect(useVault.getState().view).toBeNull();

    await click("work/b.md");
    expect(selected()).toEqual(["work/b.md"]);
    await click("d.md", { shiftKey: true });
    expect(selected()).toEqual(["work/b.md", "c.md", "d.md"]);

    // Right-click a selected row: the batch menu; trash takes the three at once.
    await act(async () => {
      row("c.md").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 10, clientY: 10 }));
    });
    const items = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    expect(items.map((item) => item.textContent)).toEqual(["Move 3 items to…", "Move 3 items to Trash"]);
    calls.length = 0;
    await act(async () => items[1].click());
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(calls).toEqual(["trash c.md", "trash d.md", "trash work/b.md"]);

    await act(async () => root.unmount());
  });

  test("moving several entries skips the ones already there", async () => {
    calls.length = 0;
    await useVault.getState().moveEntries(["work/a.md", "c.md", "work"], "work");
    expect(calls).toEqual(["move c.md -> work"]);
  });
});
