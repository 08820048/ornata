import { describe, expect, test } from "bun:test";
import { tokenHint } from "@/lib/taskTokens";

// Wednesday 2 December 2026.
const today = new Date(2026, 11, 2);
const to = (before: string) => tokenHint(before, today)?.replacement ?? null;

describe("tokenHint", () => {
  test("priorities complete from a prefix or a Chinese word", () => {
    expect(tokenHint("Fix it !hi", today)).toEqual({ from: 7, replacement: "!high", ghost: "gh" });
    expect(to("x !u")).toBe("!urgent");
    expect(to("x !高")).toBe("!high");
    expect(to("x !紧")).toBe("!urgent");
    expect(to("x !high")).toBeNull();
    expect(to("x !")).toBeNull();
    expect(to("Hello!hi")).toBeNull();
  });

  test("days by name land on a date", () => {
    expect(to("x @tom")).toBe("@2026-12-03");
    expect(to("x @明天")).toBe("@2026-12-03");
    expect(to("x @后天")).toBe("@2026-12-04");
    expect(to("x @today")).toBe("@2026-12-02");
    expect(to("x @fri")).toBe("@2026-12-04");
    expect(to("x @wed")).toBe("@2026-12-09"); // the next one, not today
    expect(to("x @周五")).toBe("@2026-12-04");
    expect(to("x @下周一")).toBe("@2026-12-07");
    expect(to("x @next fri")).toBe("@2026-12-11");
    expect(to("x @下周")).toBe("@2026-12-07");
  });

  test("offsets and month-day", () => {
    expect(to("x @+3")).toBe("@2026-12-05");
    expect(to("x @2w")).toBe("@2026-12-16");
    expect(to("x @3天")).toBe("@2026-12-05");
    expect(to("x @12-25")).toBe("@2026-12-25");
    expect(to("x @1/5")).toBe("@2027-01-05");
    expect(to("x @2-30")).toBeNull();
  });

  test("stays quiet where it would guess or where nothing is left to do", () => {
    expect(to("mail @m")).toBeNull();
    expect(to("x @someone")).toBeNull();
    expect(to("x @2026-12-25")).toBeNull();
    expect(to("a@tom")).toBeNull();
    expect(to("x @3")).toBeNull();
  });
});
