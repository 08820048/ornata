import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { glideScroll, stopGlide } from "@/lib/glide";

/**
 * Two writing aids that can be on together or apart, switched from React
 * with `setTypewriter` (focus mode and the settings live outside the editor):
 *
 * - `center` — typewriter scrolling, in focus mode: the line being written
 *   stays at the middle of the pane.
 * - `dim` — paragraph focus (⌘⇧P): every block but the one being written is
 *   dimmed. The block under the caret gets `tw-current` (and its list item
 *   `tw-current-item`); the dimming itself is CSS on everything without it.
 *
 * In a split only the focused pane has them; the others stay fully readable.
 */
export interface TypewriterState {
  center: boolean;
  dim: boolean;
}

const OFF: TypewriterState = { center: false, dim: false };

export const typewriterKey = new PluginKey<TypewriterState>("typewriter");

const LIST_ITEMS = new Set(["listItem", "taskItem"]);
/** How long the page takes to bring the caret's line to the middle (s). */
const SCROLL_SETTLE = 0.18;

export function setTypewriter(view: EditorView, next: TypewriterState) {
  const now = typewriterKey.getState(view.state) ?? OFF;
  if (now.center === next.center && now.dim === next.dim) return;
  view.dispatch(view.state.tr.setMeta(typewriterKey, next));
}

export interface CurrentBlocks {
  /** The top-level block holding the caret. */
  block: { from: number; to: number } | null;
  /** The innermost list item holding it, if it is in a list. */
  item: { from: number; to: number } | null;
}

export function currentBlocks(state: EditorState): CurrentBlocks {
  const { $head } = state.selection;
  if ($head.depth === 0) {
    // A selected top-level leaf (image, rule): the node right after the pos.
    const node = state.selection.$from.nodeAfter;
    const from = state.selection.from;
    return { block: node ? { from, to: from + node.nodeSize } : null, item: null };
  }
  const span = (depth: number) => ({ from: $head.before(depth), to: $head.after(depth) });
  let item: CurrentBlocks["item"] = null;
  for (let depth = $head.depth; depth > 1 && !item; depth--) {
    if (LIST_ITEMS.has($head.node(depth).type.name)) item = span(depth);
  }
  return { block: span(1), item };
}

export function typewriterDecorations(state: EditorState): DecorationSet {
  const { block, item } = currentBlocks(state);
  const decorations: Decoration[] = [];
  if (block) decorations.push(Decoration.node(block.from, block.to, { class: "tw-current" }));
  if (item) decorations.push(Decoration.node(item.from, item.to, { class: "tw-current-item" }));
  return DecorationSet.create(state.doc, decorations);
}

/** The scrollTop that puts the caret's middle at the middle of the scroller. */
export function centeredScrollTop(
  caret: { top: number; bottom: number },
  scroller: { top: number; height: number; scrollTop: number },
): number {
  const caretMiddle = (caret.top + caret.bottom) / 2;
  const middle = scroller.top + scroller.height / 2;
  return Math.max(0, Math.round(scroller.scrollTop + caretMiddle - middle));
}

class TypewriterView {
  private root: HTMLElement | null = null;

  constructor(
    private view: EditorView,
    private typing: () => boolean,
  ) {}

  update(view: EditorView, prev: EditorState) {
    this.view = view;
    const on = typewriterKey.getState(view.state)?.center;
    if (!on) return;
    const turnedOn = !typewriterKey.getState(prev)?.center;
    const moved = !prev.selection.eq(view.state.selection) || !prev.doc.eq(view.state.doc);
    // A click or a drag must not pull the text out from under the pointer:
    // only typing and keyboard movement re-centre.
    if (turnedOn || (moved && this.typing())) this.center();
  }

  private center() {
    const root = this.view.dom.closest<HTMLElement>(".page-scroll");
    if (!root) return;
    let caret: { top: number; bottom: number };
    try {
      caret = this.view.coordsAtPos(this.view.state.selection.head);
    } catch {
      return;
    }
    const box = root.getBoundingClientRect();
    const to = centeredScrollTop(caret, { top: box.top, height: box.height, scrollTop: root.scrollTop });
    this.root = root;
    // A spring, not a tween: a held arrow key retargets it every keystroke,
    // and it carries on at the speed it has instead of starting over.
    glideScroll(root, to, SCROLL_SETTLE);
  }

  destroy() {
    if (this.root) stopGlide(this.root);
  }
}

export const Typewriter = Extension.create({
  name: "typewriter",

  addProseMirrorPlugins() {
    let typing = false;
    return [
      new Plugin<TypewriterState>({
        key: typewriterKey,
        state: {
          init: () => OFF,
          apply: (tr, now) => (tr.getMeta(typewriterKey) as TypewriterState | undefined) ?? now,
        },
        props: {
          decorations: (state) =>
            typewriterKey.getState(state)?.dim ? typewriterDecorations(state) : null,
          handleDOMEvents: {
            keydown: () => {
              typing = true;
              return false;
            },
            mousedown: () => {
              typing = false;
              return false;
            },
          },
        },
        view: (view) => new TypewriterView(view, () => typing),
      }),
    ];
  },
});
