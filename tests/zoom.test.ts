import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { normalizeZoom, stepZoom, ZOOM_STEPS } from "../src/lib/zoom";

test("zoom steps up and down through the presets and stops at the ends", () => {
  expect(stepZoom(1, 1)).toBe(1.1);
  expect(stepZoom(1.1, 1)).toBe(1.25);
  expect(stepZoom(1, -1)).toBe(0.9);
  expect(stepZoom(ZOOM_STEPS[0], -1)).toBe(ZOOM_STEPS[0]);
  expect(stepZoom(1.6, 1)).toBe(1.6);
  expect(stepZoom(1.4, 0)).toBe(1);
  expect(normalizeZoom(3)).toBe(1);
  expect(normalizeZoom(1.25)).toBe(1.25);
});

test("the note text and title read the zoom factor", () => {
  const css = readFileSync("src/styles.css", "utf8");
  expect(css).toContain("calc(var(--note-size, 15px) * var(--note-zoom, 1))");
  expect(readFileSync("src/components/editor/TitleInput.tsx", "utf8")).toContain("var(--note-zoom,1)");
});
