import { describe, expect, test } from "bun:test";
import { changedBlocks } from "../src/lib/changedBlocks";

describe("changed blocks", () => {
  test("an added block and an edited one are found, the rest is not", () => {
    const before = ["# Plan", "intro", "- a", "end"];
    const after = ["# Plan", "intro, edited", "- a", "new line", "end"];
    expect(changedBlocks(before, after)).toEqual([1, 3]);
  });

  test("removals alone change no block that is left", () => {
    expect(changedBlocks(["a", "b", "c"], ["a", "c"])).toEqual([]);
  });

  test("nothing changed, or everything new", () => {
    expect(changedBlocks(["a", "b"], ["a", "b"])).toEqual([]);
    expect(changedBlocks([], ["a", "b"])).toEqual([0, 1]);
  });

  test("a block moved elsewhere counts where it landed", () => {
    expect(changedBlocks(["a", "b", "c", "d"], ["a", "c", "d", "b"])).toEqual([3]);
  });
});
