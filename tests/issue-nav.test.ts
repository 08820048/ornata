import { describe, expect, test } from "bun:test";
import { stepCursor } from "@/lib/issueNav";

const board = [["a1", "a2", "a3"], [], ["c1"], ["d1", "d2"]];

describe("stepCursor", () => {
  test("no cursor (or a vanished one) lands on the first card", () => {
    expect(stepCursor(board, null, "down")).toBe("a1");
    expect(stepCursor(board, "gone", "left")).toBe("a1");
    expect(stepCursor([[], []], null, "down")).toBeNull();
  });

  test("up and down stay in the column and stop at its ends", () => {
    expect(stepCursor(board, "a1", "down")).toBe("a2");
    expect(stepCursor(board, "a3", "down")).toBe("a3");
    expect(stepCursor(board, "a1", "up")).toBe("a1");
  });

  test("sideways skips empty columns and keeps the height when it can", () => {
    expect(stepCursor(board, "a3", "right")).toBe("c1");
    expect(stepCursor(board, "c1", "right")).toBe("d1");
    expect(stepCursor(board, "d2", "left")).toBe("c1");
    expect(stepCursor(board, "a2", "left")).toBe("a2");
    expect(stepCursor(board, "d1", "right")).toBe("d1");
  });
});
