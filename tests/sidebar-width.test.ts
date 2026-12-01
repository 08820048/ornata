import { describe, expect, test } from "bun:test";
import { clampSidebar, SIDEBAR_DEFAULT, SIDEBAR_MAX, SIDEBAR_MIN } from "../src/lib/sidebarWidth";

describe("sidebar width", () => {
  test("stays between its limits", () => {
    expect(clampSidebar(100)).toBe(SIDEBAR_MIN);
    expect(clampSidebar(900)).toBe(SIDEBAR_MAX);
    expect(clampSidebar(300.4)).toBe(300);
    expect(clampSidebar(Number.NaN)).toBe(SIDEBAR_DEFAULT);
  });

  test("takes no more than a share of a narrow window, but never less than its minimum", () => {
    expect(clampSidebar(480, 800)).toBe(360);
    expect(clampSidebar(480, 300)).toBe(SIDEBAR_MIN);
  });
});
