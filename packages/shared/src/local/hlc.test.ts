import { describe, expect, it } from "vitest";
import type { Id } from "../domain/primitives";
import { compareHlc, hlcNow, hlcReceive, hlcZero } from "./hlc";
import { hlcSchema } from "./records";

const A = "0193a5b2-7c00-7000-8000-0000000000a1" as Id;
const B = "0193a5b2-7c00-7000-8000-0000000000b2" as Id;
const T = 1_765_400_000_000;

describe("the hybrid logical clock", () => {
  it("S1: is written millis-counter-device, valid for the record schema", () => {
    const c = hlcNow(hlcZero(A), T, A);
    expect(c).toBe(`${T}-0000-${A}`);
    expect(hlcSchema.safeParse(c).success).toBe(true);
    expect(hlcSchema.safeParse(hlcZero(A)).success).toBe(true);
  });

  it("S1: hlcNow never goes backwards when the wall clock does", () => {
    const first = hlcNow(hlcZero(A), T, A);
    const second = hlcNow(first, T - 60_000, A);
    const third = hlcNow(second, T - 120_000, A);
    expect(second).toBe(`${T}-0001-${A}`);
    expect(third).toBe(`${T}-0002-${A}`);
    expect(compareHlc(second, first)).toBeGreaterThan(0);
    expect(compareHlc(third, second)).toBeGreaterThan(0);
    // The same millis: the counter moves.
    expect(hlcNow(third, T, A)).toBe(`${T}-0003-${A}`);
    // A later wall clock resets the counter.
    expect(hlcNow(third, T + 1, A)).toBe(`${T + 1}-0000-${A}`);
  });

  it("S1: counter overflow rolls the millis", () => {
    expect(hlcNow(`${T}-fffe-${A}`, T, A)).toBe(`${T}-ffff-${A}`);
    expect(hlcNow(`${T}-ffff-${A}`, T, A)).toBe(`${T + 1}-0000-${A}`);
    expect(hlcNow(`${T}-ffff-${A}`, T - 5, A)).toBe(`${T + 1}-0000-${A}`);
  });

  it("S1: hlcNow stamps this device even after absorbing another's clock", () => {
    const last = hlcReceive(hlcZero(A), `${T}-0004-${B}`, T - 10);
    expect(last.endsWith(A)).toBe(true);
    expect(hlcNow(last, T - 10, A).endsWith(A)).toBe(true);
  });

  it("S1: hlcReceive absorbs a later remote", () => {
    const last = hlcNow(hlcZero(A), T, A);
    const remote = `${T + 5_000}-0007-${B}`;
    const after = hlcReceive(last, remote, T);
    expect(compareHlc(after, remote)).toBeGreaterThan(0);
    expect(after).toBe(`${T + 5_000}-0008-${A}`);
    // The next local write is after the remote one, even with a slow wall clock.
    const next = hlcNow(after, T + 1, A);
    expect(compareHlc(next, remote)).toBeGreaterThan(0);
  });

  it("S1: hlcReceive keeps the later of last and wall clock against an older remote", () => {
    const last = `${T}-0003-${A}`;
    expect(hlcReceive(last, `${T - 1}-0009-${B}`, T - 50)).toBe(
      `${T}-0004-${A}`,
    );
    expect(hlcReceive(last, `${T - 1}-0009-${B}`, T + 10)).toBe(
      `${T + 10}-0000-${A}`,
    );
    // The same millis on both: past the higher counter.
    expect(hlcReceive(last, `${T}-0009-${B}`, T)).toBe(`${T}-000a-${A}`);
  });

  it("a counter in no known form reads as the highest: what follows is above it", () => {
    const odd = `${T}-zzzz-${B}`;
    const next = hlcReceive(hlcZero(A), odd, T - 10);
    expect(next).toBe(`${T + 1}-0000-${A}`);
    expect(compareHlc(next, odd)).toBeGreaterThan(0);
    expect(hlcNow(odd, T - 10, A)).toBe(`${T + 1}-0000-${A}`);
    expect(hlcReceive(hlcZero(A), `${T}-1zzz-${B}`, T - 10)).toBe(next);
  });

  it("S1: hlcZero sorts below every real clock; ties go to the higher device id", () => {
    expect(hlcZero(A)).toBe(`0000000000000-0000-${A}`);
    expect(compareHlc(hlcZero(B), `0000000000001-0000-${A}`)).toBeLessThan(0);
    expect(compareHlc(hlcZero(B), hlcNow(hlcZero(A), 1, A))).toBeLessThan(0);
    // Two zero clocks, and two equal millis and counters: the higher device id.
    expect(compareHlc(hlcZero(A), hlcZero(B))).toBeLessThan(0);
    expect(compareHlc(`${T}-0001-${B}`, `${T}-0001-${A}`)).toBeGreaterThan(0);
    expect(compareHlc(`${T}-0001-${A}`, `${T}-0001-${A}`)).toBe(0);
    // The counter before the device, the millis before the counter.
    expect(compareHlc(`${T}-0002-${A}`, `${T}-0001-${B}`)).toBeGreaterThan(0);
    expect(compareHlc(`${T + 1}-0000-${A}`, `${T}-ffff-${B}`)).toBeGreaterThan(
      0,
    );
  });
});
