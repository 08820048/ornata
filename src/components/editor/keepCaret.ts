import { Selection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";

/**
 * Keeping the caret where it was across a replacement of the whole document
 * (a merge with an agent's change on disk): by its top-level block — found
 * again by its text, nearest the old index — and its offset in that block, so
 * lines added or removed elsewhere don't move it.
 */
export interface CaretAnchor {
  index: number;
  text: string;
  offset: number;
}

function blockStart(editor: Editor, index: number): number {
  const { doc } = editor.state;
  let start = 0;
  for (let i = 0; i < index; i += 1) start += doc.child(i).nodeSize;
  return start;
}

export function caretAnchor(editor: Editor): CaretAnchor | null {
  const { doc, selection } = editor.state;
  const index = selection.$from.index(0);
  if (index >= doc.childCount) return null;
  return { index, text: doc.child(index).textContent, offset: selection.from - blockStart(editor, index) };
}

export function restoreCaret(editor: Editor, anchor: CaretAnchor | null) {
  const { doc } = editor.state;
  if (!anchor || doc.childCount === 0) return;
  let best = -1;
  let distance = Infinity;
  doc.forEach((node, _offset, index) => {
    if (node.textContent === anchor.text && Math.abs(index - anchor.index) < distance) {
      best = index;
      distance = Math.abs(index - anchor.index);
    }
  });
  const index = best >= 0 ? best : Math.min(anchor.index, doc.childCount - 1);
  const start = blockStart(editor, index);
  const pos = Math.min(start + anchor.offset, start + doc.child(index).nodeSize - 1);
  const selection = Selection.near(doc.resolve(Math.max(0, pos)));
  editor.view.dispatch(editor.state.tr.setSelection(selection).setMeta("addToHistory", false));
}
