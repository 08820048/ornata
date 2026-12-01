import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { tokenHint, type TokenHint } from "@/lib/taskTokens";

const key = new PluginKey("taskTokens");

/**
 * While a `!priority` or `@date` token is typed in a task item, the rest of
 * it shows faintly after the caret (`lib/taskTokens.ts`); Tab writes the
 * token the parser reads. Only the caret's own line is looked at, and only
 * up to the caret, so it costs the same in any length of note.
 */
function hintAt(state: EditorState): { hint: TokenHint; from: number; to: number } | null {
  const { selection } = state;
  if (!selection.empty) return null;
  const $from = selection.$from;
  const parent = $from.parent;
  if (!parent.isTextblock || $from.depth < 1 || $from.node($from.depth - 1).type.name !== "taskItem") return null;
  // Only at the end of the word: the next character, if any, is a space.
  const next = parent.textBetween($from.parentOffset, Math.min(parent.content.size, $from.parentOffset + 1), "", "￼");
  if (next && !/\s/.test(next)) return null;
  // One character per position for leaf nodes too, so offsets map back.
  const before = parent.textBetween(0, $from.parentOffset, "", "￼");
  const hint = tokenHint(before);
  if (!hint) return null;
  return { hint, from: $from.start() + hint.from, to: $from.pos };
}

export const TaskTokens = Extension.create({
  name: "taskTokens",
  // Tab must reach us before the task list sinks the item.
  priority: 1100,

  addKeyboardShortcuts() {
    return {
      Tab: ({ editor }) => {
        if (editor.view.composing) return false;
        const found = hintAt(editor.state);
        if (!found) return false;
        editor.view.dispatch(editor.state.tr.insertText(found.hint.replacement, found.from, found.to));
        return true;
      },
    };
  },

  addProseMirrorPlugins() {
    let view: EditorView | null = null;
    return [
      new Plugin({
        key,
        view(editorView) {
          view = editorView;
          return { destroy: () => void (view = null) };
        },
        props: {
          decorations(state) {
            // Nothing over text an input method is still composing.
            if (view?.composing) return null;
            const found = hintAt(state);
            if (!found) return null;
            const ghost = found.hint.ghost;
            return DecorationSet.create(state.doc, [
              Decoration.widget(
                found.to,
                () => {
                  const span = document.createElement("span");
                  span.className = "task-token-ghost";
                  span.textContent = ghost;
                  span.setAttribute("aria-hidden", "true");
                  return span;
                },
                { side: 1, key: `ghost:${ghost}`, ignoreSelection: true },
              ),
            ]);
          },
        },
      }),
    ];
  },
});
