import { afterAll, beforeAll, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

process.env.NODE_ENV = "development";

mock.module("@tauri-apps/api/core", () => ({ convertFileSrc: (p: string) => p, invoke: async () => null }));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => undefined, emit: async () => undefined }));
mock.module("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ label: "main" }) }));
mock.module("@tauri-apps/plugin-opener", () => ({ openUrl: async () => undefined, openPath: async () => undefined }));

type Ipc = typeof import("../src/lib/ipc").ipc;
let React: typeof import("react");
let createRoot: typeof import("react-dom/client").createRoot;
let LibraryView: typeof import("../src/components/library/LibraryView").LibraryView;
let useVault: typeof import("../src/stores/vault").useVault;
let useLibrary: typeof import("../src/stores/library").useLibrary;
let ipc: Ipc;
const original: Partial<Ipc> = {};
const calls: string[] = [];
let restoreRect: (() => void) | null = null;

const TREE = [
  {
    name: "work",
    rel: "work",
    kind: "folder" as const,
    modifiedMs: 0,
    children: [{ name: "a", rel: "work/a.md", kind: "note" as const, modifiedMs: 0 }],
  },
  { name: "c", rel: "c.md", kind: "note" as const, modifiedMs: 0 },
];

/** Where each card sits: happy-dom lays nothing out, and dnd-kit hit-tests by rects. */
const RECTS: Record<string, [number, number]> = { work: [0, 40], "c.md": [300, 40] };

beforeAll(async () => {
  GlobalRegistrator.register();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const proto = Element.prototype;
  const rect = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function (this: Element) {
    const at = RECTS[this.getAttribute("title") ?? ""];
    if (!at) return rect.call(this);
    const [x, y] = at;
    return { x, y, left: x, top: y, width: 200, height: 240, right: x + 200, bottom: y + 240, toJSON() {} } as DOMRect;
  };
  // The grid's columns come from the pane's width.
  const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 1000 });
  restoreRect = () => {
    proto.getBoundingClientRect = rect;
    if (width) Object.defineProperty(HTMLElement.prototype, "clientWidth", width);
    else delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
  };
  React = await import("react");
  ({ createRoot } = await import("react-dom/client"));
  ({ LibraryView } = await import("../src/components/library/LibraryView"));
  ({ useVault } = await import("../src/stores/vault"));
  ({ useLibrary } = await import("../src/stores/library"));
  ({ ipc } = await import("../src/lib/ipc"));
  for (const key of ["moveEntry", "loadTree", "noteHeads"] as const) {
    (original as Record<string, unknown>)[key] = ipc[key];
  }
  ipc.moveEntry = async (rel, dir) => {
    calls.push(`move ${rel} -> ${dir}`);
    return { next: `${dir ? `${dir}/` : ""}${rel.split("/").pop()}`, rewrites: [], files: [] } as never;
  };
  ipc.loadTree = (async () => TREE) as never;
  ipc.noteHeads = (async () => []) as never;
});

afterAll(async () => {
  Object.assign(ipc, original);
  restoreRect?.();
  useVault.setState({ view: null, tree: [] });
  await GlobalRegistrator.unregister();
});

test("a note card dragged onto a folder card moves into it, and opens nothing", async () => {
  const { act } = React;
  useVault.setState({ status: "ready", tree: TREE, view: null });
  useLibrary.getState().setDir("");
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(React.createElement(LibraryView, { active: true })));

  const card = container.querySelector<HTMLElement>('[title="c.md"]')!;
  expect(card).not.toBeNull();
  const pointer = (type: string, target: EventTarget, x: number, y: number) =>
    act(async () => {
      target.dispatchEvent(
        new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, isPrimary: true }),
      );
    });

  calls.length = 0;
  await pointer("pointerdown", card, 400, 160);
  await pointer("pointermove", document, 380, 160); // past the 6px threshold: the drag starts
  await pointer("pointermove", document, 100, 160); // over the folder
  await pointer("pointermove", document, 101, 161);
  await pointer("pointerup", document, 101, 161);
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

  expect(calls).toEqual(["move c.md -> work"]);
  expect(useVault.getState().view).toBeNull();
  await act(async () => root.unmount());
});
