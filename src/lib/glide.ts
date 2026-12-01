/**
 * Scrolling that glides: a jump to a heading, a search hit or a revealed
 * line rises quickly and lands softly, like a lens pulling focus, instead of
 * cutting there. The path is a critically damped spring, so it never
 * overshoots, and a new destination taken mid-flight (the next search hit,
 * a held arrow key in typewriter mode) carries on from where the page is and
 * at the speed it is going, so the page never lurches or restarts.
 *
 * Each scroller has at most one glide. Scrolling by hand (wheel, touchpad,
 * scrollbar) during a glide hands the page back to the user at once. With
 * "reduce motion" on, the page is placed at its destination directly.
 */

/** How long a jump takes to settle, by default (seconds). */
export const JUMP_SETTLE = 0.65;

/** A spring at rest this close (px) and this slow (px/s) has arrived. */
const REST_DISTANCE = 0.5;
const REST_SPEED = 12;
/** A frame longer than this is taken as this long, so a stalled tab doesn't fling. */
const MAX_STEP = 1 / 30;

export interface SpringState {
  value: number;
  velocity: number;
}

/**
 * One step of a critically damped spring toward `target`, `dt` seconds on,
 * with natural frequency `omega` (rad/s): the exact solution
 * x(t) = (x₀ + (v₀ + ω·x₀)·t)·e^(−ωt), so steps of any length agree.
 */
export function springStep(state: SpringState, target: number, omega: number, dt: number): SpringState {
  const x0 = state.value - target;
  const v0 = state.velocity;
  const decay = Math.exp(-omega * dt);
  const c = v0 + omega * x0;
  return {
    value: target + (x0 + c * dt) * decay,
    velocity: (v0 - omega * c * dt) * decay,
  };
}

/** The frequency of a spring that settles in about `seconds`. */
export function omegaFor(seconds: number): number {
  return (2 * Math.PI) / seconds;
}

export function atRest(state: SpringState, target: number): boolean {
  return Math.abs(state.value - target) < REST_DISTANCE && Math.abs(state.velocity) < REST_SPEED;
}

interface Glide extends SpringState {
  target: number;
  omega: number;
  last: number;
  /** Where this glide put the page last frame, to notice a hand scrolling. */
  placed: number;
  frame: number;
}

const glides = new WeakMap<HTMLElement, Glide>();

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

function maxScroll(el: HTMLElement) {
  return Math.max(0, el.scrollHeight - el.clientHeight);
}

/** Stop `el`'s glide where it is. */
export function stopGlide(el: HTMLElement) {
  const glide = glides.get(el);
  if (glide) cancelAnimationFrame(glide.frame);
  glides.delete(el);
}

/**
 * Glide `el`'s scrollTop to `top` over about `settle` seconds. A glide
 * already under way takes the new destination at its current speed.
 */
export function glideScroll(el: HTMLElement, top: number, settle = JUMP_SETTLE) {
  const target = Math.min(Math.max(0, Math.round(top)), maxScroll(el));
  if (prefersReducedMotion()) {
    stopGlide(el);
    el.scrollTop = target;
    return;
  }
  const running = glides.get(el);
  if (running) {
    running.target = target;
    running.omega = omegaFor(settle);
    return;
  }
  if (Math.abs(el.scrollTop - target) < 1) return;
  const glide: Glide = {
    value: el.scrollTop,
    velocity: 0,
    target,
    omega: omegaFor(settle),
    last: performance.now(),
    placed: el.scrollTop,
    frame: 0,
  };
  glides.set(el, glide);
  const tick = (now: number) => {
    if (glides.get(el) !== glide) return;
    // A hand on the wheel or the scrollbar: the page is theirs again.
    if (Math.abs(el.scrollTop - glide.placed) > 2) {
      glides.delete(el);
      return;
    }
    const dt = Math.min(Math.max(0, (now - glide.last) / 1000), MAX_STEP);
    glide.last = now;
    const next = springStep(glide, glide.target, glide.omega, dt);
    glide.value = next.value;
    glide.velocity = next.velocity;
    if (atRest(glide, glide.target)) {
      el.scrollTop = glide.target;
      glides.delete(el);
      return;
    }
    el.scrollTop = glide.value;
    glide.placed = el.scrollTop;
    glide.frame = requestAnimationFrame(tick);
  };
  glide.frame = requestAnimationFrame(tick);
}

type Block = "start" | "center" | "nearest";

/** Where in its scroller a box (in viewport coordinates) lands for an alignment. */
export function scrollTopFor(
  scroller: HTMLElement,
  rect: { top: number; height: number },
  block: Block,
  offset = 0,
): number {
  const box = scroller.getBoundingClientRect();
  const top = scroller.scrollTop + rect.top - box.top;
  if (block === "start") return top - offset;
  if (block === "center") return top - (scroller.clientHeight - rect.height) / 2;
  const bottom = top + rect.height;
  const viewTop = scroller.scrollTop;
  const viewBottom = viewTop + scroller.clientHeight;
  if (top >= viewTop + offset && bottom <= viewBottom - offset) return viewTop;
  return top < viewTop + offset ? top - offset : bottom - scroller.clientHeight + offset;
}

/** The nearest ancestor that scrolls vertically. */
export function scrollerOf(element: Element | null): HTMLElement | null {
  for (let el = element?.parentElement ?? null; el; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight) return el;
  }
  return null;
}

/** Glide `element` into view in its scroller (falls back to an instant jump). */
export function glideIntoView(element: Element, block: Block = "center", offset = 0) {
  const scroller = scrollerOf(element);
  if (!scroller) {
    element.scrollIntoView({ block });
    return;
  }
  glideScroll(scroller, scrollTopFor(scroller, element.getBoundingClientRect(), block, offset));
}

/**
 * Glide the editor's page so document position `pos` is in view: centred when
 * it is off screen, left alone when it is already comfortably visible.
 */
export function glideToPos(view: { coordsAtPos(pos: number): { top: number; bottom: number }; dom: Element }, pos: number) {
  const scroller = scrollerOf(view.dom);
  if (!scroller) return;
  let coords: { top: number; bottom: number };
  try {
    coords = view.coordsAtPos(pos);
  } catch {
    return;
  }
  const rect = { top: coords.top, height: coords.bottom - coords.top };
  const margin = Math.min(80, scroller.clientHeight / 4);
  const stay = scrollTopFor(scroller, rect, "nearest", margin);
  if (stay === scroller.scrollTop) return;
  glideScroll(scroller, scrollTopFor(scroller, rect, "center"));
}
