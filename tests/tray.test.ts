import { describe, expect, test } from "bun:test";
import { vaultNote } from "@/lib/noteRef";
import { dropUnder, putBack, remapTray, setAside } from "@/lib/tray";

const a = vaultNote("a.md");
const b = vaultNote("b.md");
const c = vaultNote("dir/c.md");
const graph = { kind: "graph" } as const;

describe("tray", () => {
  test("set aside remembers each tab's place; back puts it there", () => {
    const tabs = [a, graph, b, c];
    const tray = setAside([], tabs, [b, c]);
    expect(tray.map((i) => i.index)).toEqual([2, 3]);
    expect(putBack([a, graph], tray)).toEqual([a, graph, b, c]);
  });

  test("a shorter strip takes them at the end; open ones stay put", () => {
    const tray = setAside([], [a, b, c], [c]);
    expect(putBack([b], tray)).toEqual([b, c]);
    expect(putBack([c, b], tray)).toEqual([c, b]);
  });

  test("setting a note aside again moves it to the end, once", () => {
    const tray = setAside(setAside([], [a, b], [a, b]), [a], [a]);
    expect(tray.map((i) => i.note)).toEqual([b, a]);
  });

  test("renames and deletes follow the notes", () => {
    const tray = setAside([], [a, c], [a, c]);
    expect(remapTray(tray, "dir", "other").map((i) => i.note)).toEqual([a, vaultNote("other/c.md")]);
    expect(dropUnder(tray, "dir").map((i) => i.note)).toEqual([a]);
  });
});
