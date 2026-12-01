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

function make(markdown: string) {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: createExtensions("/vault"),
    content: markdown,
    contentType: "markdown",
  });
  // The caret at the end of the first line (a trailing empty paragraph follows lists).
  let end = 0;
  editor.state.doc.descendants((node, pos) => {
    if (!end && node.isTextblock) end = pos + 1 + node.content.size;
  });
  editor.commands.setTextSelection(end);
  return editor;
}

const ghost = (editor: InstanceType<typeof Editor>) =>
  editor.view.dom.querySelector(".task-token-ghost")?.textContent ?? null;

const tab = (editor: InstanceType<typeof Editor>) =>
  editor.view.someProp("handleKeyDown", (f) => f(editor.view, new KeyboardEvent("keydown", { key: "Tab" })));

describe("task tokens in the editor", () => {
  test("a priority prefix in a task shows the rest and Tab writes it", () => {
    const editor = make("- [ ] Fix the graph !hi");
    expect(ghost(editor)).toBe("gh");
    expect(tab(editor)).toBe(true);
    expect(editor.getMarkdown().trim()).toBe("- [ ] Fix the graph !high");
    expect(ghost(editor)).toBeNull();
    editor.destroy();
  });

  test("outside a task the same text gets nothing, and Tab is left alone", () => {
    const editor = make("- a bullet !hi");
    expect(ghost(editor)).toBeNull();
    expect(editor.getMarkdown().trim()).toBe("- a bullet !hi");
    editor.destroy();
  });
});
