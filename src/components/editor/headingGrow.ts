import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { MOTION } from "@/lib/ease";
import { prefersReducedMotion } from "@/lib/glide";

/**
 * A line that becomes a heading grows into it: typing `# ` (or a heading
 * command, or undoing one) eases the block's size, weight and spacing from
 * what it was to what it is, and the text below slides down with it instead
 * of jumping. The change itself is instant; only its look is eased, so
 * nothing waits on the animation.
 *
 * The old look has to be read before the DOM is redrawn, so it is taken in
 * the plugin state's `apply` (which runs before the view updates) from the
 * live view, and the animation is started in the plugin view's `update`.
 */

/** The properties that differ between a paragraph and the heading levels. */
const PROPS = ["fontSize", "lineHeight", "marginTop", "marginBottom", "fontWeight", "letterSpacing"] as const;
type Look = Record<(typeof PROPS)[number], string>;

interface Grow {
  /** The block's position in the new document. */
  pos: number;
  from: Look;
}

const NONE: Grow[] = [];
/** More changes than this at once is a paste or a load, not a heading being made. */
const MAX_BLOCKS = 3;
/** Changed text spanning more than this is not someone typing a heading marker. */
const MAX_SPAN = 4000;

export const headingGrowKey = new PluginKey<Grow[]>("headingGrow");

function kind(node: PMNode): string {
  return node.type.name === "heading" ? `h${node.attrs.level as number}` : node.type.name;
}

/** A block's text without a typed heading marker: the same line before and after `# `. */
function words(node: PMNode): string {
  return node.textContent.replace(/^#{1,6}\s?/, "");
}

function lookOf(el: HTMLElement): Look {
  const style = getComputedStyle(el);
  return Object.fromEntries(PROPS.map((prop) => [prop, style[prop]])) as Look;
}

/** Text blocks whose kind `tr` changed (paragraph ↔ heading, or the level), with their old look. */
export function changedBlocks(tr: Transaction, view: EditorView | null): Grow[] {
  if (!tr.docChanged || !view || view.isDestroyed || tr.before !== view.state.doc) return NONE;
  const found: Grow[] = [];
  const back = tr.mapping.invert();
  let span = 0;
  let tooMany = false;
  tr.mapping.maps.forEach((map, index) => {
    const rest = tr.mapping.slice(index + 1);
    map.forEach((_oldFrom, _oldTo, newFrom, newTo) => {
      if (tooMany) return;
      const from = Math.max(0, Math.min(tr.doc.content.size, rest.map(newFrom, -1)));
      const to = Math.max(from, Math.min(tr.doc.content.size, rest.map(newTo, 1)));
      span += to - from;
      if (span > MAX_SPAN) {
        tooMany = true;
        return;
      }
      tr.doc.nodesBetween(from, to, (node, pos) => {
        if (tooMany) return false;
        if (!node.isTextblock) return true;
        if (found.some((grow) => grow.pos === pos)) return false;
        const oldPos = back.map(pos, 1);
        const old = tr.before.nodeAt(oldPos);
        if (!old?.isTextblock || kind(old) === kind(node)) return false;
        if (node.type.name !== "heading" && old.type.name !== "heading") return false;
        // The same line restyled, not other text that landed where it was (a note loading).
        if (words(old) !== words(node)) return false;
        const dom = view.nodeDOM(oldPos);
        if (!(dom instanceof HTMLElement)) return false;
        if (found.length >= MAX_BLOCKS) {
          tooMany = true;
          return false;
        }
        found.push({ pos, from: lookOf(dom) });
        return false;
      });
    });
  });
  return tooMany || found.length === 0 ? NONE : found;
}

/** Ease `el` from `from` to how it looks now. */
function grow(el: HTMLElement, from: Look) {
  const to = lookOf(el);
  if (from.fontSize === to.fontSize && from.marginTop === to.marginTop) return;
  el.animate([{ ...from }, { ...to }], {
    duration: MOTION.normal * 1000,
    easing: "cubic-bezier(0.215, 0.61, 0.355, 1)",
  });
}

export const HeadingGrow = Extension.create({
  name: "headingGrow",

  addProseMirrorPlugins() {
    let live: EditorView | null = null;
    return [
      new Plugin<Grow[]>({
        key: headingGrowKey,
        state: {
          init: () => NONE,
          apply: (tr, found) => {
            // A transaction another plugin appends (a trailing paragraph,
            // say) comes in the same dispatch: carry what was found through it.
            if (tr.getMeta("appendedTransaction")) {
              return found === NONE ? NONE : found.map((grow) => ({ ...grow, pos: tr.mapping.map(grow.pos) }));
            }
            return prefersReducedMotion() ? NONE : changedBlocks(tr, live);
          },
        },
        view: (view) => {
          live = view;
          let seen = NONE;
          return {
            update(view) {
              const grows = headingGrowKey.getState(view.state) ?? NONE;
              if (grows === seen) return;
              seen = grows;
              for (const { pos, from } of grows) {
                const dom = view.nodeDOM(pos);
                if (dom instanceof HTMLElement && typeof dom.animate === "function") grow(dom, from);
              }
            },
            destroy() {
              live = null;
            },
          };
        },
      }),
    ];
  },
});
