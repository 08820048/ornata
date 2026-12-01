import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { mergeLines, pairLines, type TextRect } from "../src/components/editor/selectionMotion";

mock.module("@tauri-apps/api/core", () => ({ convertFileSrc: (p: string) => p, invoke: async () => null }));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => undefined, emit: async () => undefined }));
mock.module("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ label: "main" }) }));
mock.module("@tauri-apps/plugin-opener", () => ({ openUrl: async () => undefined, openPath: async () => undefined }));

let Editor: typeof import("@tiptap/core").Editor;
let createExtensions: typeof import("../src/components/editor/extensions").createExtensions;
let headingGrowKey: typeof import("../src/components/editor/headingGrow").headingGrowKey;

beforeAll(async () => {
  GlobalRegistrator.register();
  ({ Editor } = await import("@tiptap/core"));
  ({ createExtensions } = await import("../src/components/editor/extensions"));
  ({ headingGrowKey } = await import("../src/components/editor/headingGrow"));
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const rect = (top: number, bottom: number, left: number, right: number, lineHeight = 0): TextRect => ({
  top,
  bottom,
  left,
  right,
  lineHeight,
});

describe("selection lines", () => {
  test("pieces on one line are one strip", () => {
    // A bold word and the plain text around it, with a taller inline code box.
    const lines = mergeLines([rect(10, 28, 40, 90), rect(10, 28, 90, 120), rect(8, 30, 120, 160), rect(40, 58, 0, 70)]);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ left: 40, right: 160, top: 8, bottom: 30 });
    expect(lines[1]).toMatchObject({ left: 0, right: 70 });
  });

  test("lines fill their line height and meet without overlapping", () => {
    // 18px glyphs on a 30px line: the strips meet halfway, as the native highlight does.
    const lines = mergeLines([rect(6, 24, 0, 100, 30), rect(36, 54, 0, 80, 30), rect(66, 84, 0, 40, 30)]);
    expect(lines.map((l) => [l.top, l.bottom])).toEqual([
      [0, 30],
      [30, 60],
      [60, 90],
    ]);
  });

  test("a line still selected keeps its strip; new ones grow from a neighbour; gone ones shrink into one", () => {
    const a = { top: 0, bottom: 30, left: 50, right: 300 };
    const b = { top: 30, bottom: 60, left: 0, right: 300 };
    const c = { top: 60, bottom: 90, left: 0, right: 120 };
    // Extending down a line: a and b stay, c grows out of b.
    const down = pairLines([a, b], [{ ...a }, { ...b, right: 300 }, c]);
    expect(down.from).toEqual([0, 1, 1]);
    expect(down.same).toEqual([true, true, false]);
    expect(down.leaving).toEqual([]);
    // Pulling back up: c is left, shrinking into b.
    const up = pairLines([a, b, c], [a, { ...b, right: 200 }]);
    expect(up.from).toEqual([0, 1]);
    expect(up.leaving).toEqual([{ old: 2, into: 1 }]);
  });
});

describe("heading grow", () => {
  const editorWith = (content: string) => {
    const element = document.createElement("div");
    document.body.appendChild(element);
    return new Editor({ element, extensions: createExtensions(""), content, contentType: "markdown" } as never);
  };

  test("a paragraph turned into a heading is picked up with its old look", () => {
    const editor = editorWith("First line\n\nSecond line");
    editor.commands.setTextSelection(2);
    editor.commands.setNode("heading", { level: 2 });
    const grows = headingGrowKey.getState(editor.state) ?? [];
    expect(grows).toHaveLength(1);
    expect(editor.state.doc.nodeAt(grows[0].pos)?.type.name).toBe("heading");
    expect(grows[0].from).toHaveProperty("fontSize");
    // The next transaction (typing) does not grow it again.
    editor.commands.insertContent("x");
    expect(headingGrowKey.getState(editor.state)).toHaveLength(0);
    editor.destroy();
  });

  test("typing `# ` at the start of a line grows it", () => {
    const editor = editorWith("Title");
    editor.commands.setTextSelection(1);
    const type = (text: string) => {
      const { from, to } = editor.state.selection;
      const handled = editor.view.someProp("handleTextInput", (f) =>
        f(editor.view, from, to, text, () => editor.state.tr.insertText(text, from, to)),
      );
      if (!handled) editor.view.dispatch(editor.state.tr.insertText(text, from, to));
    };
    type("#");
    type(" ");
    expect(editor.state.doc.firstChild?.type.name).toBe("heading");
    expect(headingGrowKey.getState(editor.state)).toHaveLength(1);
    editor.destroy();
  });

  test("changing the level counts; loading a note does not", () => {
    const editor = editorWith("# Title\n\nText");
    editor.commands.setTextSelection(2);
    editor.commands.setNode("heading", { level: 3 });
    expect(headingGrowKey.getState(editor.state)).toHaveLength(1);
    editor.commands.setContent(Array.from({ length: 40 }, (_, i) => `## Heading ${i}\n\nText ${i}`).join("\n\n"), {
      contentType: "markdown",
    } as never);
    expect(headingGrowKey.getState(editor.state)).toHaveLength(0);
    editor.destroy();
  });
});
