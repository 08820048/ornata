// Shared motion tokens for beui components and our own. Easing curves mirror
// the CSS custom properties in styles.css; springs are the canonical physics.
// Strong custom variants — defaults like `ease-in`/`ease-out` feel weak.

export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
export const EASE_DRAWER = [0.32, 0.72, 0, 1] as const;

/**
 * Durations by how much moves (seconds; CSS mirrors them as --motion-*):
 * a press, a tint or a hover; a control; a panel, a popover or a fold; the
 * scene. Timers that wait for the hand (a dwell, a double press) are not
 * motion and keep their own.
 */
export const MOTION = {
  quick: 0.09,
  normal: 0.2,
  panel: 0.28,
  scene: 0.42,
} as const;

/** A hover tint answers in `quick` and lets go over `normal`. */
export const HOVER_IN = MOTION.quick;
export const HOVER_OUT = MOTION.normal;

/** What appears answers at once; what leaves goes without a snap. */
export const FADE_IN = 0.065;
export const FADE_OUT = 0.14;

/**
 * What travels (a place, a size, a scale): leaves at once and comes to its
 * place a touch past it and back, about `seconds` long. A spring, so a new
 * target on the way carries on from the speed it has.
 */
export const settle = (seconds: number) =>
  ({ type: "spring", visualDuration: seconds, bounce: 0.25 }) as const;

/** What fades, tints or grows in place: the same spring, never past its end. */
export const glide = (seconds: number) =>
  ({ type: "spring", visualDuration: seconds, bounce: 0 }) as const;

/** CSS string form of EASE_OUT for inline style transitions. */
export const EASE_OUT_CSS = "cubic-bezier(0.16, 1, 0.3, 1)";

/** Press feedback on buttons and other tappable surfaces. */
export const SPRING_PRESS = {
  type: "spring",
  stiffness: 500,
  damping: 30,
  mass: 0.6,
} as const;

/** Content swaps — label/icon slots trading places inside a control. */
export const SPRING_SWAP = {
  type: "spring",
  stiffness: 460,
  damping: 30,
  mass: 0.55,
} as const;

/** Overlay panel entrances — modals and sheets summoned by pointer. */
export const SPRING_PANEL = {
  type: "spring",
  stiffness: 420,
  damping: 40,
  mass: 0.5,
} as const;

/** Shared-layout glides — pills, indicators and panels morphing between positions. */
export const SPRING_LAYOUT = {
  type: "spring",
  stiffness: 360,
  damping: 32,
  mass: 0.6,
} as const;

/** Cursor-follow physics for decorative mouse tracking (magnetic, tilt, dock). */
export const SPRING_MOUSE = {
  stiffness: 200,
  damping: 15,
  mass: 0.3,
} as const;
