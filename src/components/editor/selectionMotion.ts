import { AllSelection, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { atRest, omegaFor, prefersReducedMotion, type SpringState, springStep } from "@/lib/glide";

/**
 * The text selection, drawn by us so it can move. The native highlight jumps
 * from one shape to the next; this one is a strip per line whose four edges
 * are springs, so widening or narrowing a selection (dragging, ⇧-arrows,
 * double-click to a word, triple-click to a line) slides the ends to their
 * new places, a line added to the selection grows out of the line nearest to
 * it, and a line leaving it fades as it shrinks into its neighbour. Only a
 * selection appearing from nothing fades in; one going away fades out.
 *
 * The native highlight is made transparent while ours is shown (the
 * `selection-drawn` class on the editor), and comes back for whatever this
 * does not draw: node, table-cell and very large selections, and with
 * "reduce motion" on.
 *
 * Like the caret (`cursorMotion.ts`), geometry is measured once per
 * selection change, frames only move boxes, and the loop runs only while
 * something is moving. The layer lives inside the page, so it scrolls with
 * the text.
 */

/** How long a selection edge takes to reach a new place (seconds): quick
 *  enough to keep up with a dragging pointer. */
export const SELECTION_SETTLE = 0.16;
/** Beyond this the native highlight is used: measuring it per change costs more than it is worth. */
const MAX_CHARS = 40_000;
const MAX_TEXT_NODES = 800;
const MAX_STEP = 1 / 30;
/** Boxes that scroll sideways inside the page; text cut off by them is not drawn past their edge. */
const SIDE_SCROLLERS = "pre, .tableWrapper";

export interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** A piece of selected text on screen, and the line height of the text it is in. */
export interface TextRect extends Box {
  lineHeight: number;
}

/**
 * One box per visual line: rects that share a line are joined, and each line
 * is grown to its full line height (so the lines of a paragraph meet, as the
 * native highlight does) without overlapping the next.
 */
export function mergeLines(rects: readonly TextRect[]): Box[] {
  const lines: Array<Box & { lineHeight: number }> = [];
  const sorted = [...rects].sort((a, b) => a.top - b.top || a.left - b.left);
  for (const rect of sorted) {
    const line = lines.find((l) => {
      const overlap = Math.min(l.bottom, rect.bottom) - Math.max(l.top, rect.top);
      return overlap > 0.5 * Math.min(l.bottom - l.top, rect.bottom - rect.top);
    });
    if (line) {
      line.top = Math.min(line.top, rect.top);
      line.bottom = Math.max(line.bottom, rect.bottom);
      line.left = Math.min(line.left, rect.left);
      line.right = Math.max(line.right, rect.right);
      line.lineHeight = Math.max(line.lineHeight, rect.lineHeight);
    } else {
      lines.push({ ...rect });
    }
  }
  lines.sort((a, b) => a.top - b.top);
  const boxes = lines.map(({ top, bottom, left, right, lineHeight }) => {
    const height = Math.max(bottom - top, lineHeight);
    const middle = (top + bottom) / 2;
    return { top: middle - height / 2, bottom: middle + height / 2, left, right };
  });
  for (let i = 1; i < boxes.length; i++) {
    const above = boxes[i - 1];
    const box = boxes[i];
    if (box.top < above.bottom) {
      const seam = (box.top + above.bottom) / 2;
      above.bottom = seam;
      box.top = seam;
    }
  }
  return boxes;
}

export interface Pairing {
  /** For each new line, the old line it continues (or grows out of), or -1 for none. */
  from: number[];
  /** Whether that old line is the same line (kept) rather than a neighbour it grows from. */
  same: boolean[];
  /** Old lines that are no longer selected, each with the new line it shrinks into. */
  leaving: Array<{ old: number; into: number }>;
}

/**
 * Which drawn line becomes which: a line still selected keeps its strip; a
 * new line grows from the old one nearest it; an old line that is gone
 * shrinks into the new one nearest it.
 */
export function pairLines(old: readonly Box[], next: readonly Box[]): Pairing {
  const used = new Set<number>();
  const from: number[] = [];
  const same: boolean[] = [];
  next.forEach((box) => {
    const index = old.findIndex((o, i) => !used.has(i) && Math.abs(o.top - box.top) < 2 && Math.abs(o.bottom - box.bottom) < 2);
    if (index >= 0) used.add(index);
    from.push(index);
    same.push(index >= 0);
  });
  const centre = (b: Box) => (b.top + b.bottom) / 2;
  const nearest = (to: Box, among: readonly Box[]) => {
    let best = -1;
    let distance = Infinity;
    among.forEach((b, i) => {
      const d = Math.abs(centre(b) - centre(to));
      if (d < distance) {
        distance = d;
        best = i;
      }
    });
    return best;
  };
  next.forEach((box, i) => {
    if (from[i] < 0) from[i] = nearest(box, old);
  });
  const leaving: Pairing["leaving"] = [];
  old.forEach((box, i) => {
    if (!used.has(i)) leaving.push({ old: i, into: nearest(box, next) });
  });
  return { from, same, leaving };
}

const EDGES = ["top", "bottom", "left", "right"] as const;

interface Strip {
  el: HTMLDivElement;
  edges: Record<(typeof EDGES)[number], SpringState>;
  target: Box;
  leaving: boolean;
}

function still(box: Box): Strip["edges"] {
  return {
    top: { value: box.top, velocity: 0 },
    bottom: { value: box.bottom, velocity: 0 },
    left: { value: box.left, velocity: 0 },
    right: { value: box.right, velocity: 0 },
  };
}

function current(strip: Strip): Box {
  const { top, bottom, left, right } = strip.edges;
  return { top: top.value, bottom: bottom.value, left: left.value, right: right.value };
}

function lineHeightOf(el: Element, cache: Map<Element, number>): number {
  let height = cache.get(el);
  if (height === undefined) {
    const style = getComputedStyle(el);
    height = Number.parseFloat(style.lineHeight);
    if (!Number.isFinite(height)) height = Number.parseFloat(style.fontSize) * 1.2;
    if (!Number.isFinite(height)) height = 0;
    cache.set(el, height);
  }
  return height;
}

/** The selected text between `from` and `to` as screen rects, or null when there is too much of it. */
function measure(view: EditorView, from: number, to: number): TextRect[] | null {
  const start = view.domAtPos(from);
  const end = view.domAtPos(to);
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  const walker = document.createTreeWalker(view.dom, NodeFilter.SHOW_TEXT);
  const first =
    range.startContainer.nodeType === Node.TEXT_NODE
      ? range.startContainer
      : (range.startContainer.childNodes[range.startOffset] ?? range.startContainer);
  walker.currentNode = first;
  const piece = document.createRange();
  const heights = new Map<Element, number>();
  const clips = new Map<Element, DOMRect | null>();
  const clipOf = (el: Element) => {
    const box = el.closest(SIDE_SCROLLERS);
    if (!box) return null;
    if (!clips.has(box)) clips.set(box, box.getBoundingClientRect());
    return clips.get(box) ?? null;
  };
  const rects: TextRect[] = [];
  let count = 0;
  let node: Node | null = first.nodeType === Node.TEXT_NODE ? first : walker.nextNode();
  for (; node; node = walker.nextNode()) {
    const text = node as Text;
    if (range.comparePoint(text, 0) > 0) break;
    if (range.comparePoint(text, text.length) < 0) continue;
    if (++count > MAX_TEXT_NODES) return null;
    const startOffset = text === range.startContainer ? range.startOffset : 0;
    const endOffset = text === range.endContainer ? range.endOffset : text.length;
    if (endOffset <= startOffset || !text.parentElement) continue;
    piece.setStart(text, startOffset);
    piece.setEnd(text, endOffset);
    const lineHeight = lineHeightOf(text.parentElement, heights);
    const clip = clipOf(text.parentElement);
    for (const r of piece.getClientRects()) {
      const left = clip ? Math.max(r.left, clip.left) : r.left;
      const right = clip ? Math.min(r.right, clip.right) : r.right;
      if (right - left < 0.5 || r.height < 0.5) continue;
      rects.push({ top: r.top, bottom: r.bottom, left, right, lineHeight });
    }
  }
  return rects;
}

export class SelectionMotion {
  private readonly layer: HTMLDivElement;
  private strips: Strip[] = [];
  private visible = false;
  private doc: EditorView["state"]["doc"];
  private destroyed = false;
  private frame = 0;
  private last = 0;
  private readonly omega = omegaFor(SELECTION_SETTLE);
  private readonly resizeObserver: ResizeObserver | null;

  constructor(
    private readonly view: EditorView,
    private readonly container: HTMLElement,
  ) {
    this.layer = document.createElement("div");
    this.layer.className = "selection-motion";
    this.layer.setAttribute("aria-hidden", "true");
    container.appendChild(this.layer);
    this.doc = view.state.doc;
    view.dom.addEventListener("focus", this.onFocusChange);
    view.dom.addEventListener("blur", this.onFocusChange);
    // A code block or table scrolled sideways moves the text under the strips.
    view.dom.addEventListener("scroll", this.onInnerScroll, true);
    // Text that reflows under a selection (a wider window, an image loading
    // above it) moves its lines: measure again and jump there.
    this.resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            if (this.visible) this.sync(true);
          });
    this.resizeObserver?.observe(view.dom);
  }

  /** Draw the current selection, moving toward it unless `snap`. */
  sync(snap = false) {
    if (this.destroyed || this.view.isDestroyed) return;
    const edited = this.view.state.doc !== this.doc;
    this.doc = this.view.state.doc;
    const boxes = this.targets();
    if (!boxes) {
      // Text typed over a selection replaces it: the old highlight must not
      // linger over the new text, so it goes at once.
      this.hide(boxes === undefined && !edited);
      return;
    }
    this.view.dom.classList.add("selection-drawn");
    if (!this.visible || snap) {
      this.place(boxes);
      if (!this.visible) {
        this.visible = true;
        this.layer.dataset.visible = "true";
      }
      return;
    }
    this.retarget(boxes);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    this.view.dom.removeEventListener("focus", this.onFocusChange);
    this.view.dom.removeEventListener("blur", this.onFocusChange);
    this.view.dom.removeEventListener("scroll", this.onInnerScroll, true);
    this.resizeObserver?.disconnect();
    this.view.dom.classList.remove("selection-drawn");
    this.layer.remove();
  }

  private readonly onFocusChange = () => this.sync();

  private readonly onInnerScroll = () => {
    if (this.visible) this.sync(true);
  };

  /**
   * The lines to draw, in the layer's coordinates: `undefined` when there is
   * no selection to show (fade out), `null` when it is left to the native
   * highlight (hide at once).
   */
  private targets(): Box[] | null | undefined {
    const { selection } = this.view.state;
    if (selection.empty || !this.view.hasFocus()) return undefined;
    if (!(selection instanceof TextSelection || selection instanceof AllSelection)) return null;
    if (prefersReducedMotion() || selection.to - selection.from > MAX_CHARS) return null;
    let rects: TextRect[] | null;
    try {
      rects = measure(this.view, selection.from, selection.to);
    } catch {
      return null;
    }
    if (!rects) return null;
    if (rects.length === 0) return undefined;
    const origin = this.container.getBoundingClientRect();
    return mergeLines(rects).map((box) => ({
      top: box.top - origin.top,
      bottom: box.bottom - origin.top,
      left: box.left - origin.left,
      right: box.right - origin.left,
    }));
  }

  /** Draw `boxes` where they are, with nothing moving. */
  private place(boxes: Box[]) {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    for (const strip of this.strips) strip.el.remove();
    this.strips = boxes.map((box) => this.strip(box, box));
    for (const strip of this.strips) this.render(strip);
  }

  private retarget(boxes: Box[]) {
    const live = this.strips.filter((strip) => !strip.leaving);
    const dying = this.strips.filter((strip) => strip.leaving);
    const pairing = pairLines(
      live.map((strip) => strip.target),
      boxes,
    );
    const next: Strip[] = boxes.map((box, i) => {
      const index = pairing.from[i];
      if (index >= 0 && pairing.same[i]) {
        live[index].target = box;
        return live[index];
      }
      // A new line grows out of its nearest neighbour, from where that is now.
      return this.strip(index >= 0 ? current(live[index]) : box, box);
    });
    for (const { old, into } of pairing.leaving) {
      const strip = live[old];
      strip.leaving = true;
      strip.el.dataset.leaving = "true";
      if (into >= 0) {
        const box = boxes[into];
        const above = strip.target.top < box.top;
        // Shrink to the edge of the line it joins.
        const edge = above ? box.top : box.bottom;
        strip.target = { top: edge, bottom: edge, left: box.left, right: box.right };
      }
      dying.push(strip);
    }
    this.strips = [...next, ...dying];
    this.start();
  }

  private strip(at: Box, target: Box): Strip {
    const el = document.createElement("div");
    this.layer.appendChild(el);
    return { el, edges: still(at), target, leaving: false };
  }

  private render(strip: Strip) {
    const { top, bottom, left, right } = current(strip);
    strip.el.style.transform = `translate(${left.toFixed(2)}px, ${top.toFixed(2)}px)`;
    strip.el.style.width = `${Math.max(0, right - left).toFixed(2)}px`;
    strip.el.style.height = `${Math.max(0, bottom - top).toFixed(2)}px`;
  }

  private start() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number) => {
    const dt = Math.min(Math.max(0, (now - this.last) / 1000), MAX_STEP);
    this.last = now;
    let moving = false;
    this.strips = this.strips.filter((strip) => {
      let settled = true;
      for (const edge of EDGES) {
        const goal = strip.target[edge];
        const next = springStep(strip.edges[edge], goal, this.omega, dt);
        strip.edges[edge] = atRest(next, goal) ? { value: goal, velocity: 0 } : next;
        if (strip.edges[edge].value !== goal) settled = false;
      }
      if (settled && strip.leaving) {
        strip.el.remove();
        return false;
      }
      this.render(strip);
      if (!settled) moving = true;
      return true;
    });
    this.frame = moving ? requestAnimationFrame(this.tick) : 0;
  };

  /** Stop drawing: fade out (the selection went away) or vanish (the native highlight takes over). */
  private hide(fade: boolean) {
    this.view.dom.classList.remove("selection-drawn");
    if (!this.visible) return;
    this.visible = false;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.layer.dataset.visible = "false";
    if (!fade) {
      this.layer.dataset.instant = "true";
      requestAnimationFrame(() => delete this.layer.dataset.instant);
    }
    // The strips stay put while the layer fades; the next selection redraws them.
  }
}
