import { expect, test } from "bun:test";
import { atRest, omegaFor, springStep, type SpringState } from "../src/lib/glide";

const run = (state: SpringState, target: number, omega: number, seconds: number, step = 1 / 60) => {
  let s = state;
  let peak = s.value;
  const steps = Math.round(seconds / step);
  for (let i = 0; i < steps; i++) {
    s = springStep(s, target, omega, step);
    peak = Math.max(peak, s.value);
  }
  return { s, peak };
};

test("a jump has all but arrived by its settle time, rests soon after, and never passes its target", () => {
  const omega = omegaFor(0.65);
  expect(Math.abs(1000 - run({ value: 0, velocity: 0 }, 1000, omega, 0.65).s.value)).toBeLessThan(20);
  const { s, peak } = run({ value: 0, velocity: 0 }, 1000, omega, 1.1);
  expect(atRest(s, 1000)).toBe(true);
  expect(peak).toBeLessThanOrEqual(1000.0001);
  expect(run({ value: 0, velocity: 0 }, 1000, omega, 0.2).s.value).toBeGreaterThan(500);
});

test("steps of any length agree, so a slow frame does not change the path", () => {
  const omega = omegaFor(0.2);
  const fine = run({ value: 0, velocity: 0 }, 100, omega, 0.1, 1 / 240).s;
  const coarse = run({ value: 0, velocity: 0 }, 100, omega, 0.1, 1 / 20).s;
  expect(Math.abs(fine.value - coarse.value)).toBeLessThan(1);
});

test("a new destination mid-flight keeps the speed it had", () => {
  const omega = omegaFor(0.65);
  const mid = run({ value: 0, velocity: 0 }, 1000, omega, 0.1).s;
  expect(mid.velocity).toBeGreaterThan(0);
  const next = springStep(mid, 2000, omega, 1 / 60);
  expect(next.value).toBeGreaterThan(mid.value);
  expect(next.velocity).toBeGreaterThan(mid.velocity * 0.8);
});
