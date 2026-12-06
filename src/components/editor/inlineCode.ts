import { getMarksBetween, InputRule, markPasteRule } from "@tiptap/core";
import Code from "@tiptap/extension-code";

export const INLINE_CODE_INPUT_RE = /(?<!`)`([^`\n]+)`(?!`)$/;
export const INLINE_CODE_PASTE_RE = /(?<!`)`([^`\n]+)`(?!`)/g;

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
});
