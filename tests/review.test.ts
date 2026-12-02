import { describe, expect, test } from "bun:test";
import { unseen } from "../src/stores/review";

describe("for your review", () => {
  test("a write counts when it is after the baseline and after your last look", () => {
    const writes = [
      { rel: "old.md", agent: "codex", at: 5 },
      { rel: "seen.md", agent: "codex", at: 20 },
      { rel: "new.md", agent: "codex", at: 30 },
      { rel: "new.md", agent: "claude-code", at: 40 },
    ];
    const out = unseen(writes, 10, { "seen.md": 25 });
    expect(Object.keys(out)).toEqual(["new.md"]);
    expect(out["new.md"]).toEqual({ agent: "claude-code", at: 40 });
  });
});
