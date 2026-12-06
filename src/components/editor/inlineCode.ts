import { getMarksBetween, InputRule, markPasteRule } from "@tiptap/core";
import Code from "@tiptap/extension-code";
import type { MarkType, Node as PMNode } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { Plugin, PluginKey, TextSelection, type EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

export const INLINE_CODE_INPUT_RE = /(?<!`)`([^`\n]+)`(?!`)$/;
export const INLINE_CODE_PASTE_RE = /(?<!`)`([^`\n]+)`(?!`)/g;

interface TrackedSpan {
  from: number;
  to: number;
}

const inlineCodeEditKey = new PluginKey<TrackedSpan | null>("inlineCodeEdit");

function hasExcludedMark(state: EditorState, codeType: MarkType, from: number, to: number) {
  return getMarksBetween(from, to, state.doc).some(
    (item) => item.mark.type === codeType || item.mark.type.excludes(codeType),
  );
}

/**
 * 1:1 character map of a textblock where inline leaf atoms and existing
 * `code`-marked runs are masked as `\0`, so character offsets equal
 * ProseMirror parent offsets and backticks inside code marks are ignored.
 */
function maskedBlockText(block: PMNode): string {
  let out = "";
  block.forEach((child) => {
    if (child.isText && child.text) {
      out += child.marks.some((m) => m.type.spec.code) ? "\0".repeat(child.text.length) : child.text;
    } else {
      out += "\0".repeat(child.nodeSize);
    }
  });
  return out;
}

function isSingleBacktick(text: string, index: number) {
  return text[index] === "`" && text[index - 1] !== "`" && text[index + 1] !== "`";
}

/**
 * If `pos` sits strictly inside a non-empty single-backtick span (e.g. the
 * user typed `` `` ``, moved the caret between them, and typed content),
 * returns the `[from, to]` range covering both backticks.
 */
function surroundingInlineCode(state: EditorState, codeType: MarkType, pos: number): TrackedSpan | null {
  const $pos = state.doc.resolve(pos);
  if (!$pos.parent.isTextblock || $pos.parent.type.spec.code) return null;
  if ($pos.marks().some((m) => m.type === codeType || m.type.spec.code)) return null;

  const masked = maskedBlockText($pos.parent);
  const offset = $pos.parentOffset;

  let open = -1;
  for (let i = offset - 1; i >= 0; i--) {
    if (masked[i] === "\0" || masked[i] === "\n") return null;
    if (masked[i] === "`") {
      if (!isSingleBacktick(masked, i)) return null;
      open = i;
      break;
    }
  }
  if (open < 0) return null;

  let priorSingleBackticks = 0;
  for (let i = 0; i < open; i++) {
    if (isSingleBacktick(masked, i)) priorSingleBackticks++;
  }
  if (priorSingleBackticks % 2 !== 0) return null;

  let close = -1;
  for (let i = offset; i < masked.length; i++) {
    if (masked[i] === "\0" || masked[i] === "\n") return null;
    if (masked[i] === "`") {
      if (!isSingleBacktick(masked, i)) return null;
      close = i;
      break;
    }
  }
  if (close < 0 || close <= open + 1) return null;

  const from = $pos.start() + open;
  const to = $pos.start() + close + 1;
  if (hasExcludedMark(state, codeType, from, to)) return null;
  return { from, to };
}

function validInlineCodeSpan(state: EditorState, codeType: MarkType, span: TrackedSpan): string | null {
  if (span.from < 0 || span.to > state.doc.content.size || span.to - span.from < 3) return null;
  const $from = state.doc.resolve(span.from);
  const $to = state.doc.resolve(span.to);
  if (!$from.sameParent($to) || $from.parent.type.spec.code) return null;

  const masked = maskedBlockText($from.parent);
  const open = $from.parentOffset;
  const close = $to.parentOffset - 1;
  if (!isSingleBacktick(masked, open) || !isSingleBacktick(masked, close)) return null;

  const inner = masked.slice(open + 1, close);
  if (!inner || inner.includes("`") || inner.includes("\0") || inner.includes("\n")) return null;
  if (hasExcludedMark(state, codeType, span.from, span.to)) return null;
  return inner;
}

export const InlineCode = Code.extend({
  addInputRules() {
    return [
      new InputRule({
        find: INLINE_CODE_INPUT_RE,
        handler: ({ state, range, match }) => {
          const codeText = match[1];
          if (!codeText) return null;
          if (range.from < 0 || range.to > state.doc.content.size || range.from > range.to) {
            return null;
          }
          const $from = state.doc.resolve(range.from);
          const $to = state.doc.resolve(range.to);
          if (!$from.sameParent($to)) return null;
          if (range.from < range.to && state.doc.textBetween(range.from, range.to, "\0", "\0").includes("\0")) {
            return null;
          }
          const excluded = getMarksBetween(range.from, range.to, state.doc).some(
            (item) => item.mark.type !== this.type && item.mark.type.excludes(this.type),
          );
          if (excluded) return null;
          state.tr
            .replaceWith(range.from, range.to, state.schema.text(codeText, [this.type.create()]))
            .removeStoredMark(this.type);
        },
      }),
    ];
  },

  addPasteRules() {
    return [
      markPasteRule({
        find: INLINE_CODE_PASTE_RE,
        type: this.type,
      }),
    ];
  },

  addProseMirrorPlugins() {
    const codeType = this.type;
    let view: EditorView | null = null;
    return [
      ...(this.parent?.() ?? []),
      new Plugin<TrackedSpan | null>({
        key: inlineCodeEditKey,
        view(editorView) {
          view = editorView;
          return { destroy: () => void (view = null) };
        },
        state: {
          init: () => null,
          apply(tr, prev, _oldState, newState) {
            if (tr.getMeta(inlineCodeEditKey) === "clear" || tr.getMeta("history$") || tr.getMeta("paste")) {
              return null;
            }
            if (tr.docChanged) {
              if (!newState.selection.empty) return null;
              return surroundingInlineCode(newState, codeType, newState.selection.from);
            }
            return prev;
          },
        },
        appendTransaction(transactions, _oldState, newState) {
          if (view?.composing) return null;
          if (transactions.some((tr) => tr.getMeta("history$") || tr.getMeta(inlineCodeEditKey) === "clear")) {
            return null;
          }
          const span = inlineCodeEditKey.getState(newState);
          if (!span) return null;
          const { from: selFrom, to: selTo } = newState.selection;
          if (selFrom > span.from && selTo < span.to) return null;

          const codeText = validInlineCodeSpan(newState, codeType, span);
          const tr = newState.tr.setMeta(inlineCodeEditKey, "clear");
          if (!codeText) return tr;

          closeHistory(tr);
          tr.replaceWith(span.from, span.to, newState.schema.text(codeText, [codeType.create()]));
          if (newState.selection instanceof TextSelection) {
            const mapPos = (pos: number) =>
              pos <= span.from ? tr.mapping.map(pos, -1) : tr.mapping.map(pos, 1);
            tr.setSelection(
              TextSelection.create(tr.doc, mapPos(newState.selection.anchor), mapPos(newState.selection.head)),
            );
          }
          tr.removeStoredMark(codeType);
          return tr;
        },
      }),
    ];
  },
});
