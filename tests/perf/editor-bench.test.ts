// Long-note benchmark for the editor: how long one keystroke, one autosave
// serialisation and one load take in notes of growing size, with every
// extension the app uses. Run with `bun run bench:editor`; skipped in plain
// `bun test`. happy-dom does no layout or painting, so the numbers are the
// editor's own work per keystroke (plugins, decorations, view update) — the
// part Ornata controls — not a frame time. Sizes: ORNATA_BENCH_SIZES=20000,100000.
//
// 2026-11-30, Apple Silicon, this dense test note (a callout, two footnotes, a
// table and code in every section), typing p50: 20k chars 8.5 → 1.4 ms,
// 100k 29 → 15 ms, 300k 155 → 65 ms, after callouts, footnotes, task stamps,
// broken links and heading chevrons stopped rebuilding the whole note per
// keystroke (editor/incremental.ts). What is left grows with the number of
// decorations ProseMirror has to compare and with prosemirror-tables.
import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

mock.module("@tauri-apps/api/core", () => ({ convertFileSrc: (p: string) => p, invoke: async () => null }));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => undefined, emit: async () => undefined }));
mock.module("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ label: "main" }) }));
mock.module("@tauri-apps/plugin-opener", () => ({ openUrl: async () => undefined, openPath: async () => undefined }));

const RUN = process.env.ORNATA_BENCH === "1";
const SIZES = (process.env.ORNATA_BENCH_SIZES ?? "50000,200000,1000000").split(",").map(Number);
const KEYS = 100;

let Editor: typeof import("@tiptap/core").Editor;
let createExtensions: typeof import("../../src/components/editor/extensions").createExtensions;

beforeAll(async () => {
  if (!RUN) return;
  GlobalRegistrator.register();
  ({ Editor } = await import("@tiptap/core"));
  ({ createExtensions } = await import("../../src/components/editor/extensions"));
});
afterAll(async () => {
  if (RUN) await GlobalRegistrator.unregister();
});

/** One "chapter" of a realistic note: everything the editor decorates. */
function chapter(n: number): string {
  return [
    `## Chapter ${n}`,
    "",
    `Plain prose with **bold**, *italic*, \`code\`, a [link](projects/plan-${n % 7}.md) and a footnote[^${n}].`,
    "Another sentence so the paragraph wraps like real writing does, with a #tag and a date @2026-11-30.",
    "",
    "> [!note]",
    "> A callout with a line of text.",
    "",
    `- [ ] task ${n} !high`,
    "- [x] done task",
    "  - nested note under it",
    "1. first",
    "2. second",
    "",
    "| a | b |",
    "| --- | :---: |",
    `| ${n} | cell |`,
    "",
    "```ts",
    `const value${n} = compute(${n});`,
    "```",
    "",
    `[^${n}]: The footnote's text.`,
    "",
  ].join("\n");
}

function note(chars: number): string {
  const parts = ["# Long note", ""];
  let length = 0;
  for (let n = 1; length < chars; n++) {
    const next = chapter(n);
    parts.push(next);
    length += next.length;
  }
  return parts.join("\n");
}

const percentile = (values: number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
};
const ms = (n: number) => `${n.toFixed(2)} ms`;

describe.skipIf(!RUN)("long-note editor benchmark", () => {
  const rows: Record<string, string>[] = [];

  for (const size of SIZES) {
    test(`${size.toLocaleString("en")} characters`, () => {
      const markdown = note(size);
      let started = performance.now();
      const editor = new Editor({
        element: document.createElement("div"),
        extensions: createExtensions(""),
        content: markdown,
        contentType: "markdown",
      } as never);
      const load = performance.now() - started;

      // Type in the middle of the note, as a user editing an old section does.
      let pos = Math.floor(editor.state.doc.content.size / 2);
      editor.state.doc.nodesBetween(pos, editor.state.doc.content.size, (node, at) => {
        if (node.isTextblock && node.type.name === "paragraph" && at >= pos) {
          pos = at + 1;
          return false;
        }
        return pos === Math.floor(editor.state.doc.content.size / 2);
      });
      editor.commands.setTextSelection(pos);
      const typing: number[] = [];
      for (let i = 0; i < KEYS; i++) {
        started = performance.now();
        editor.view.dispatch(editor.state.tr.insertText("x"));
        typing.push(performance.now() - started);
      }
      const backspace: number[] = [];
      for (let i = 0; i < KEYS; i++) {
        started = performance.now();
        const { from } = editor.state.selection;
        editor.view.dispatch(editor.state.tr.delete(from - 1, from));
        backspace.push(performance.now() - started);
      }
      const save: number[] = [];
      for (let i = 0; i < 5; i++) {
        started = performance.now();
        (editor as unknown as { getMarkdown(): string }).getMarkdown();
        save.push(performance.now() - started);
      }
      editor.destroy();
      rows.push({
        size: size.toLocaleString("en"),
        load: ms(load),
        "type p50": ms(percentile(typing, 50)),
        "type p95": ms(percentile(typing, 95)),
        "backspace p50": ms(percentile(backspace, 50)),
        "backspace p95": ms(percentile(backspace, 95)),
        "autosave p50": ms(percentile(save, 50)),
      });
      expect(typing.length).toBe(KEYS);
    }, 600_000);
  }

  afterAll(() => {
    console.log("\nEditor work per operation (happy-dom; no layout or paint):");
    console.table(rows);
  });
});
