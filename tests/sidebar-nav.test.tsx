import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import {
  countNotes,
  findTreeNode,
  folderCrumbs,
  recentBands,
  splitOrderPrefix,
} from "../src/lib/tree";
import type { TreeNode } from "../src/lib/types";

process.env.NODE_ENV = "development";

mock.module("@tauri-apps/api/core", () => ({
  convertFileSrc: (p: string) => p,
  invoke: async (command: string) => (command === "list_projects" ? [] : null),
}));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => undefined, emit: async () => undefined }));
mock.module("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ label: "main" }) }));
mock.module("@tauri-apps/plugin-opener", () => ({ openUrl: async () => undefined, openPath: async () => undefined }));

let React: typeof import("react");
let createRoot: typeof import("react-dom/client").createRoot;
let Sidebar: typeof import("../src/components/layout/Sidebar").Sidebar;
let useVault: typeof import("../src/stores/vault").useVault;
let useReview: typeof import("../src/stores/review").useReview;
let useSidebarNav: typeof import("../src/stores/sidebarNav").useSidebarNav;

const NOW = new Date(2026, 11, 6, 15, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

const SAMPLE_TREE: TreeNode[] = [
  {
    name: "课程",
    rel: "课程",
    kind: "folder",
    modifiedMs: NOW,
    children: [
      {
        name: "独游手册",
        rel: "课程/独游手册",
        kind: "folder",
        modifiedMs: NOW,
        children: [
          { name: "01 选题是唯一不能返工的决定", rel: "课程/独游手册/01 选题是唯一不能返工的决定.md", kind: "note", modifiedMs: NOW - 60_000 },
          { name: "02 微信小游戏是怎么挣钱的", rel: "课程/独游手册/02 微信小游戏是怎么挣钱的.md", kind: "note", modifiedMs: NOW - 3 * DAY },
          { name: "事实核查清单", rel: "课程/独游手册/事实核查清单.md", kind: "note", modifiedMs: NOW - 45 * DAY },
        ],
      },
    ],
  },
  { name: "Welcome", rel: "Welcome.md", kind: "note", modifiedMs: NOW - 15 * DAY },
];

beforeAll(async () => {
  GlobalRegistrator.register();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  delete (window.Element.prototype as { animate?: unknown }).animate;
  delete (window.HTMLElement.prototype as { animate?: unknown }).animate;
  React = await import("react");
  ({ createRoot } = await import("react-dom/client"));
  ({ Sidebar } = await import("../src/components/layout/Sidebar"));
  ({ useVault } = await import("../src/stores/vault"));
  ({ useReview } = await import("../src/stores/review"));
  ({ useSidebarNav } = await import("../src/stores/sidebarNav"));
});

afterAll(async () => {
  useSidebarNav.setState({ root: "", mode: "tree", focusDir: null, focusDirection: 1 });
  useReview.setState({ root: "", pending: {}, seen: {}, baseline: 0 });
  useVault.setState({ view: null, tree: [], root: "" });
  await GlobalRegistrator.unregister();
});

describe("book-index tree helpers", () => {
  test("splitOrderPrefix separates chapter numbers while sparing dates and plain titles", () => {
    expect(splitOrderPrefix("01 选题是唯一不能返工的决定")).toEqual({
      prefix: "01",
      label: "选题是唯一不能返工的决定",
    });
    expect(splitOrderPrefix("10-项目")).toEqual({ prefix: "10", label: "项目" });
    expect(splitOrderPrefix("2.1 Intro")).toEqual({ prefix: "2.1", label: "Intro" });
    expect(splitOrderPrefix("03. 规划")).toEqual({ prefix: "03", label: "规划" });
    expect(splitOrderPrefix("2026-12-06")).toBeNull();
    expect(splitOrderPrefix("Welcome")).toBeNull();
    expect(splitOrderPrefix("01   ")).toBeNull();
  });

  test("countNotes, findTreeNode and folderCrumbs walk nested folders", () => {
    expect(countNotes(SAMPLE_TREE[0])).toBe(3);
    expect(findTreeNode(SAMPLE_TREE, "课程/独游手册")?.name).toBe("独游手册");
    expect(folderCrumbs("课程/独游手册/01 选题")).toEqual([
      { name: "课程", rel: "课程" },
      { name: "独游手册", rel: "课程/独游手册" },
      { name: "01 选题", rel: "课程/独游手册/01 选题" },
    ]);
  });

  test("recentBands groups notes into Nearness bands newest-first and drops empty ones", () => {
    const notes: TreeNode[] = [
      { name: "old", rel: "old.md", kind: "note", modifiedMs: NOW - 40 * DAY },
      { name: "month", rel: "month.md", kind: "note", modifiedMs: NOW - 15 * DAY },
      { name: "week", rel: "week.md", kind: "note", modifiedMs: NOW - 3 * DAY },
      { name: "today-a", rel: "today-a.md", kind: "note", modifiedMs: NOW - 30_000 },
      { name: "today-b", rel: "today-b.md", kind: "note", modifiedMs: NOW - 10_000 },
    ];
    const bands = recentBands(notes, NOW);
    expect(bands.map((b) => [b.band, b.notes.map((n) => n.name)])).toEqual([
      ["today", ["today-b", "today-a"]],
      ["week", ["week"]],
      ["month", ["month"]],
      ["earlier", ["old"]],
    ]);
  });
});

describe("Sidebar creative navigation (Plan C)", () => {
  test("folder focus drills down, scopes Recent bands, and steps back via crumbs", async () => {
    const { act } = React;
    useVault.setState({
      status: "ready",
      root: "/vault-c",
      name: "Vault",
      tree: SAMPLE_TREE,
      expanded: new Set(["课程"]),
      view: null,
      pinned: [],
    });
    useReview.setState({ root: "/vault-c", pending: {}, seen: {}, baseline: 0 });
    useSidebarNav.setState({ root: "/vault-c", mode: "tree", focusDir: null, focusDirection: 1 });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(Sidebar)));

    // Collapsed folder "独游手册" displays its nested note count (3).
    const handbookRow = container.querySelector<HTMLElement>('[data-rel="课程/独游手册"]')!;
    expect(handbookRow.textContent).toContain("3");

    // Double-click focuses into 独游手册 — Welcome disappears, chapters start at top level.
    await act(async () => {
      handbookRow.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    expect(useSidebarNav.getState().focusDir).toBe("课程/独游手册");
    expect(container.querySelector('[data-rel="Welcome.md"]')).toBeNull();
    expect(container.querySelector('[data-rel="课程/独游手册/01 选题是唯一不能返工的决定.md"]')).not.toBeNull();

    // Switch to Recent tab: scoped to focused folder (Welcome excluded).
    const tabs = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Index", "Recent"]);
    await act(async () => tabs[1].click());
    expect(container.textContent).toContain("选题是唯一不能返工的决定");
    expect(container.textContent).not.toContain("Welcome");

    // Step up returns to parent folder "课程".
    const upBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Up one folder"]')!;
    await act(async () => upBtn.click());
    expect(useSidebarNav.getState().focusDir).toBe("课程");

    // Exit focus returns to whole vault.
    const exitBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Back to all notes"]')!;
    await act(async () => exitBtn.click());
    expect(useSidebarNav.getState().focusDir).toBeNull();

    await act(async () => root.unmount());
    container.remove();
  });

  test("Review tab appears only when agents have unseen writes and returns to Index when cleared", async () => {
    const { act } = React;
    useVault.setState({
      status: "ready",
      root: "/vault-review",
      name: "Vault",
      tree: SAMPLE_TREE,
      expanded: new Set(),
      view: null,
      pinned: [],
    });
    useReview.setState({
      root: "/vault-review",
      baseline: 1,
      seen: {},
      pending: {
        "课程/独游手册/01 选题是唯一不能返工的决定.md": { agent: "claude-code", at: NOW },
      },
    });
    useSidebarNav.setState({ root: "/vault-review", mode: "tree", focusDir: null, focusDirection: 1 });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(Sidebar)));

    const tabs = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs.length).toBe(3);
    expect(tabs[2].textContent).toContain("Review");
    expect(tabs[2].textContent).toContain("1");

    await act(async () => tabs[2].click());
    expect(useSidebarNav.getState().mode).toBe("review");
    expect(container.textContent).toContain("选题是唯一不能返工的决定");

    const markAll = container.querySelector<HTMLButtonElement>('button[title="Mark all as seen"]')!;
    await act(async () => markAll.click());
    expect(useSidebarNav.getState().mode).toBe("tree");

    await act(async () => root.unmount());
    container.remove();
  });
});
