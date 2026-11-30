/**
 * ⌘= / ⌘− / ⌘0: the note's text alone grows or shrinks (headings, code,
 * tables and the title with it, since they are sized in em from it), the rest
 * of the window stays as it is. A factor on <html> as `--note-zoom`, read by
 * `.prose-note` and `.note-title`; remembered on this machine, main window
 * only, so exports keep the stock size.
 */
export const ZOOM_STEPS = [0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6] as const;

const STORAGE_KEY = "ornata:noteZoom";

/** The next step up (+1) or down (−1) from `current`, or 1 for 0 (reset). */
export function stepZoom(current: number, direction: 1 | -1 | 0): number {
  if (direction === 0) return 1;
  if (direction > 0) return ZOOM_STEPS.find((z) => z > current + 1e-6) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
  return [...ZOOM_STEPS].reverse().find((z) => z < current - 1e-6) ?? ZOOM_STEPS[0];
}

export function normalizeZoom(value: unknown): number {
  return typeof value === "number" && (ZOOM_STEPS as readonly number[]).includes(value) ? value : 1;
}

let zoom = 1;

export function currentZoom(): number {
  return zoom;
}

export function applyZoom(next: number) {
  zoom = normalizeZoom(next);
  document.documentElement.style.setProperty("--note-zoom", String(zoom));
  try {
    localStorage.setItem(STORAGE_KEY, String(zoom));
  } catch {
    // storage disabled — the zoom still applies until restart
  }
}

export function cachedZoom(): number {
  try {
    return normalizeZoom(Number(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return 1;
  }
}
