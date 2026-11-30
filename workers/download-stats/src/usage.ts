// The app's anonymous daily usage counts (src-tauri/src/usage_report.rs): one POST
// per finished day with the app's version and system, counts by event name and the
// settings' choices. Pure so it can be tested. Everything is checked against a shape
// that leaves no room for free text; anything else is dropped, a body that is not a
// report at all is refused.

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/;
const PLATFORM = /^(?:darwin|windows|linux)-(?:aarch64|x86_64)$/;
const EVENT = /^[a-z][a-z0-9_:.-]{0,47}$/;
const SETTING = /^[A-Za-z][A-Za-z0-9_.-]{0,31}$/;
/** Analytics Engine takes 250 data points per request; keep well under. */
const MAX_POINTS = 200;
const MAX_COUNT = 100_000;
/** A day may arrive late (the app was closed); older ones are refused. */
const MAX_AGE_DAYS = 15;
export const MAX_BODY = 16 * 1024;

export interface Report {
  day: string;
  version: string;
  target: string;
  /** `event` → count; settings arrive as `setting:key=value` → 1. */
  points: Array<[string, number]>;
}

export function parseReport(body: unknown, now: Date): Report | null {
  if (!body || typeof body !== "object") return null;
  const { day, v, t, counts, settings } = body as Record<string, unknown>;
  if (typeof day !== "string" || !DAY.test(day)) return null;
  const age = (now.getTime() - Date.parse(`${day}T00:00:00Z`)) / 86_400_000;
  if (!(age >= 0 && age <= MAX_AGE_DAYS)) return null;
  if (typeof v !== "string" || !VERSION.test(v) || typeof t !== "string" || !PLATFORM.test(t)) return null;
  if (!counts || typeof counts !== "object") return null;

  const points: Array<[string, number]> = [];
  for (const [event, n] of Object.entries(counts as Record<string, unknown>)) {
    if (EVENT.test(event) && Number.isInteger(n) && (n as number) > 0) {
      points.push([event, Math.min(n as number, MAX_COUNT)]);
    }
  }
  if (settings && typeof settings === "object") {
    for (const [key, value] of Object.entries(settings as Record<string, unknown>)) {
      if (SETTING.test(key) && typeof value === "string" && SETTING.test(value)) {
        points.push([`setting:${key}=${value}`, 1]);
      }
    }
  }
  return { day, version: v, target: t, points: points.slice(0, MAX_POINTS) };
}
