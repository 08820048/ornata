/**
 * The sidebar's width: dragged on its right edge, remembered on this machine
 * (not per vault — it is about the screen, not the notes).
 */

export const SIDEBAR_DEFAULT = 240;
export const SIDEBAR_MIN = 200;
export const SIDEBAR_MAX = 480;
/** The sidebar never takes more than this share of the window. */
const MAX_SHARE = 0.45;
/** One arrow-key step on the resize handle. */
export const SIDEBAR_STEP = 16;

const KEY = "ornata.sidebarWidth";

/** `width` kept between the limits, and to a share of a `windowWidth`-wide window. */
export function clampSidebar(width: number, windowWidth = Infinity): number {
  const max = Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, Math.floor(windowWidth * MAX_SHARE)));
  if (!Number.isFinite(width)) return SIDEBAR_DEFAULT;
  return Math.round(Math.min(Math.max(width, SIDEBAR_MIN), max));
}

export function readSidebarWidth(): number {
  try {
    const saved = Number(localStorage.getItem(KEY));
    return saved ? clampSidebar(saved) : SIDEBAR_DEFAULT;
  } catch {
    return SIDEBAR_DEFAULT;
  }
}

export function saveSidebarWidth(width: number) {
  try {
    if (width === SIDEBAR_DEFAULT) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(width));
  } catch {
    /* private mode: the width still holds for this session */
  }
}
