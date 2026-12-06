import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

mock.module("@tauri-apps/api/core", () => ({
  convertFileSrc: (path: string) => path,
  invoke: async () => null,
}));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => undefined, emit: async () => undefined }));
mock.module("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ label: "main" }) }));
mock.module("@tauri-apps/plugin-opener", () => ({ openUrl: async () => undefined, openPath: async () => undefined }));

let Editor: typeof import("@tiptap/core").Editor;
let createExtensions: typeof import("../src/components/editor/extensions").createExtensions;

beforeAll(async () => {
  GlobalRegistrator.register();
  ({ Editor } = await import("@tiptap/core"));
  ({ createExtensions } = await import("../src/components/editor/extensions"));
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

function inputChunk(editor: InstanceType<typeof Editor>, text: string) {
  const { from, to } = editor.state.selection;
  const handled = editor.view.someProp("handleTextInput", (f) => f(editor.view, from, to, text));
  if (!handled) editor.view.dispatch(editor.state.tr.insertText(text, from, to));
}

function type(editor: InstanceType<typeof Editor>, text: string) {
  for (const char of text) inputChunk(editor, char);
}

function make(content = "<p></p>") {
  return new Editor({
    element: document.createElement("div"),
    extensions: createExtensions("/vault"),
    content,
  });
}

function firstParagraphContent(editor: InstanceType<typeof Editor>) {
  return editor.getJSON().content?.[0]?.content ?? [];
}

describe("InlineCode input rule", () => {
  test("turns `hi ,this is coder` into inline code when typed character by character", () => {
    const editor = make();
    type(editor, "`hi ,this is coder`");
    expect(firstParagraphContent(editor)).toEqual([
      { type: "text", marks: [{ type: "code" }], text: "hi ,this is coder" },
    ]);
    type(editor, " next");
    expect(firstParagraphContent(editor)).toEqual([
      { type: "text", marks: [{ type: "code" }], text: "hi ,this is coder" },
      { type: "text", text: " next" },
    ]);
    editor.destroy();
  });

  test("preserves preceding Chinese text, quotes, and matching characters", () => {
    const cases: Array<[string, Array<{ type: string; text: string; marks?: Array<{ type: string }> }>]> = [
      [
        "输入`hi ,this is coder`",
        [
          { type: "text", text: "输入" },
          { type: "text", marks: [{ type: "code" }], text: "hi ,this is coder" },
        ],
      ],
      [
        "输入“`hi ,this is coder`”",
        [
          { type: "text", text: "输入“" },
          { type: "text", marks: [{ type: "code" }], text: "hi ,this is coder" },
          { type: "text", text: "”" },
        ],
      ],
      [
        "a`a`",
        [
          { type: "text", text: "a" },
          { type: "text", marks: [{ type: "code" }], text: "a" },
        ],
      ],
    ];
    for (const [input, expected] of cases) {
      const editor = make();
      type(editor, input);
      expect(firstParagraphContent(editor)).toEqual(expected);
      editor.destroy();
    }
  });

  test("handles multi-character IME commits ending with a closing backtick", () => {
    const editor = make();
    inputChunk(editor, "输入“`hi ,this is ");
    inputChunk(editor, "coder`");
    expect(firstParagraphContent(editor)).toEqual([
      { type: "text", text: "输入“" },
      { type: "text", marks: [{ type: "code" }], text: "hi ,this is coder" },
    ]);
    editor.destroy();

    const whole = make();
    inputChunk(whole, "`hi ,this is coder`");
    expect(firstParagraphContent(whole)).toEqual([
      { type: "text", marks: [{ type: "code" }], text: "hi ,this is coder" },
    ]);
    whole.destroy();

    const replaced = make();
    inputChunk(replaced, "`hi ,this is coder");
    replaced.commands.setTextSelection({ from: 14, to: 19 });
    inputChunk(replaced, "coder`");
    expect(firstParagraphContent(replaced)).toEqual([
      { type: "text", marks: [{ type: "code" }], text: "hi ,this is coder" },
    ]);
    replaced.destroy();
  });

  test("handles compositionend when the closing backtick is already in the document", async () => {
    const editor = make();
    editor.view.dispatch(editor.state.tr.insertText("输入“`hi ,this is coder`", 1, 1));
    editor.commands.setTextSelection(24);
    editor.view.someProp("handleDOMEvents", (handlers) => {
      handlers.compositionend?.(editor.view, new Event("compositionend"));
      return false;
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(firstParagraphContent(editor)).toEqual([
      { type: "text", text: "输入“" },
      { type: "text", marks: [{ type: "code" }], text: "hi ,this is coder" },
    ]);
    editor.destroy();
  });

  test("does not trigger on double/triple backticks or break fenced code blocks", () => {
    const editor = make();
    type(editor, "``hi`");
    expect(firstParagraphContent(editor)).toEqual([{ type: "text", text: "``hi`" }]);
    editor.destroy();

    const fence = make();
    type(fence, "```ts ");
    expect(fence.getJSON().content?.[0]?.type).toBe("codeBlock");
    expect(fence.getJSON().content?.[0]?.attrs?.language).toBe("ts");
    fence.destroy();
  });

  test("supports undoInputRule right after conversion", () => {
    const editor = make();
    type(editor, "输入`hi ,this is coder`");
    expect(firstParagraphContent(editor)).toEqual([
      { type: "text", text: "输入" },
      { type: "text", marks: [{ type: "code" }], text: "hi ,this is coder" },
    ]);
    expect(editor.commands.undoInputRule()).toBe(true);
    expect(firstParagraphContent(editor)).toEqual([{ type: "text", text: "输入`hi ,this is coder`" }]);
    editor.destroy();
  });

  test("does not cross inline leaf nodes like hardBreak", () => {
    for (const html of ["<p>`foo<br>bar</p>", "<p>hello world `foo<br>bar</p>"]) {
      const editor = make(html);
      const end = editor.state.doc.content.size - 1;
      editor.commands.setTextSelection(end);
      inputChunk(editor, "`");
      expect(firstParagraphContent(editor).some((node) => node.type === "hardBreak")).toBe(true);
      expect(firstParagraphContent(editor).some((node) => node.marks?.some((m) => m.type === "code"))).toBe(false);
      editor.destroy();
    }
  });

  test("replaces a text selection with a multi-char inline code commit", () => {
    const editor = make("<p>hello world</p>");
    editor.commands.setTextSelection({ from: 7, to: 12 });
    inputChunk(editor, "`hi ,this is coder`");
    expect(firstParagraphContent(editor)).toEqual([
      { type: "text", text: "hello " },
      { type: "text", marks: [{ type: "code" }], text: "hi ,this is coder" },
    ]);
    editor.destroy();
  });
});
