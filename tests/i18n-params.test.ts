import { describe, expect, test } from "bun:test";
import { translate } from "../src/lib/i18n";

describe("message placeholders", () => {
  test("single and double braces are both filled, with no braces left over", () => {
    expect(translate("en", "find.position", { index: 3, count: 10 })).toBe("3 of 10");
    expect(translate("en", "library.moveTitle", { name: "Plan" })).toBe("Move “Plan” to");
    expect(translate("zh-CN", "zoom.level", { percent: 150 })).toBe("正文大小 150%");
  });

  test("a placeholder without a value is left as written", () => {
    expect(translate("en", "search.more")).toBe("{{count}} more");
  });
});
