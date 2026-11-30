import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseReport } from "../workers/download-stats/src/usage";

const now = new Date("2026-11-30T12:00:00Z");
const report = {
  day: "2026-11-29",
  v: "0.14.0",
  t: "darwin-aarch64",
  counts: { app_open: 3, "tool:read_note": 12, "client:claude-code": 12 },
  settings: { theme: "system", darkPalette: "tokyoTechno", agentAccess: "readWrite" },
};

test("a day's report becomes one point per event and per setting", () => {
  expect(parseReport(report, now)).toEqual({
    day: "2026-11-29",
    version: "0.14.0",
    target: "darwin-aarch64",
    points: [
      ["app_open", 3],
      ["tool:read_note", 12],
      ["client:claude-code", 12],
      ["setting:theme=system", 1],
      ["setting:darkPalette=tokyoTechno", 1],
      ["setting:agentAccess=readWrite", 1],
    ],
  });
});

test("anything shaped like free text is dropped, and a body that is not a report is refused", () => {
  const odd = parseReport(
    {
      ...report,
      counts: { "my secret note.md": 1, "tool:read_note": -1, palette: 1.5, Upper: 1, ok: 1e9 },
      settings: { theme: "a b", "path/x": "y", language: "en" },
    },
    now,
  );
  expect(odd?.points).toEqual([["ok", 100_000], ["setting:language=en", 1]]);
  expect(parseReport({ ...report, day: "2026-10-01" }, now)).toBeNull();
  expect(parseReport({ ...report, day: "2026-12-01" }, now)).toBeNull();
  expect(parseReport({ ...report, v: "latest" }, now)).toBeNull();
  expect(parseReport({ ...report, t: "plan9-mips" }, now)).toBeNull();
  expect(parseReport("hello", now)).toBeNull();
  const many = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`e${i}`, 1]));
  expect(parseReport({ ...report, counts: many }, now)?.points.length).toBe(200);
});

test("the app's feature names match on both sides", () => {
  const rust = readFileSync("src-tauri/src/usage.rs", "utf8");
  const list = rust.slice(rust.indexOf("pub const FEATURES"), rust.indexOf("];", rust.indexOf("pub const FEATURES")));
  const inRust = [...list.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).filter((e) => e !== "app_open");
  const ts = readFileSync("src/lib/usage.ts", "utf8");
  const inTs = [...ts.matchAll(/\| "([a-z_]+)"/g)].map((m) => m[1]);
  expect(inTs.sort()).toEqual(inRust.sort());
});
