import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

mock.module("@tauri-apps/api/core", () => ({ convertFileSrc: (p: string) => p, invoke: async () => null }));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => undefined, emit: async () => undefined }));
mock.module("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ label: "main" }) }));
mock.module("@tauri-apps/plugin-opener", () => ({ openUrl: async () => undefined, openPath: async () => undefined }));

let Editor: typeof import("@tiptap/core").Editor;
let EditorState: typeof import("@tiptap/pm/state").EditorState;
let TextSelection: typeof import("@tiptap/pm/state").TextSelection;
let createExtensions: typeof import("../src/components/editor/extensions").createExtensions;

beforeAll(async () => {
  GlobalRegistrator.register();
  ({ Editor } = await import("@tiptap/core"));
  ({ EditorState, TextSelection } = await import("@tiptap/pm/state"));
  ({ createExtensions } = await import("../src/components/editor/extensions"));
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const NOTE = [
  "# Notes",
  "",
  "Intro with a footnote[^a] and another[^b].",
  "",
  "> [!tip] Title",
  "> body",
  "",
  "- [ ] task ◷2026-11-30T10:00",
  "- [x] done ✓2026-11-30T11:00",
  "",
  "> plain quote",
  "",
  "Middle paragraph.",
  "",
  "[^a]: First.",
  "",
  "[^b]: Second.",
  "",
].join("\n");

type Described = { from: number; to: number; what: string };
function describeAll(state: InstanceType<typeof EditorState>, keys: string[]): Described[] {
  const out: Described[] = [];
  for (const plugin of state.plugins) {
    const key = (plugin as unknown as { key: string }).key;
    if (!keys.some((k) => key.startsWith(k))) continue;
    const set = plugin.props.decorations?.call(plugin, state) as { find(): unknown[] } | null;
    for (const d of (set?.find() ?? []) as Array<{ from: number; to: number; type: { attrs?: { class?: string }; spec?: { key?: string } } }>) {
      out.push({ from: d.from, to: d.to, what: `${key}:${d.type.attrs?.class ?? d.type.spec?.key ?? "widget"}` });
    }
  }
  return out.sort((a, b) => a.from - b.from || a.to - b.to || a.what.localeCompare(b.what));
}

const KEYS = ["callout$", "footnotes$", "plugin$", "brokenLinks$", "headingFold$"];

describe("decorations kept up to date block by block", () => {
  test("match a rebuild from scratch after every kind of edit", () => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: createExtensions(""),
      content: NOTE,
      contentType: "markdown",
    } as never);
    const text = (needle: string) => {
      let at = -1;
      editor.state.doc.descendants((node, pos) => {
        if (at < 0 && node.isText && node.text?.includes(needle)) at = pos + node.text.indexOf(needle);
      });
      if (at < 0) throw new Error(`no ${needle}`);
      return at;
    };
    const edits: Array<() => void> = [
      () => editor.commands.insertContentAt(text("Intro") + 5, " typed"),
      () => editor.commands.insertContentAt(text("Middle") + 6, "[^c]"),
      () => editor.commands.insertContentAt(text("[!tip]") + 3, "x"), // marker becomes [!txip]
      () => editor.commands.insertContentAt(text("body"), "more "),
      () => editor.commands.insertContentAt(text("task") + 4, " later ✗2026-11-30T12:00"),
      () => editor.commands.deleteRange({ from: text("Middle") - 1, to: text("Middle") + 17 }),
      () => {
        const at = text("plain quote");
        editor.commands.insertContentAt(at, "[!warning] ");
      },
      () => editor.commands.insertContentAt(text("Second."), "[^a] again "),
      () => editor.commands.setTextSelection(text("[^b]") + 1),
      () => editor.commands.insertContentAt(editor.state.doc.content.size, "\n\nNew [^d] end"),
      () => editor.commands.insertContentAt(text("Intro"), "## Sub\n\n"),
      () => editor.commands.insertContentAt(text("Second."), "see [x](missing.md) "),
      () => editor.commands.deleteRange({ from: 1, to: text("body") }),
    ];
    for (const [i, edit] of edits.entries()) {
      edit();
      const fresh = EditorState.create({
        doc: editor.state.doc,
        plugins: editor.state.plugins,
        selection: TextSelection.create(editor.state.doc, editor.state.selection.from, editor.state.selection.to),
      });
      expect({ i, decos: describeAll(editor.state, KEYS) }).toEqual({ i, decos: describeAll(fresh, KEYS) });
    }
    expect(describeAll(editor.state, ["callout$"]).length).toBeGreaterThan(0);
    editor.destroy();
  });
});
