// The month reader's keys and taps (ahead.pocket.read), shared by À venir,
// Abonnements and Rapports (reports.chart.select-a-month reuses it).
import { describe, expect, it } from "vitest";
import { readerKey, readerPoint, readerTap } from "./reader-keys";

describe("a reader always on a month (À venir, Abonnements)", () => {
  it("arrows step and stop at the ends; Home and End go to them", () => {
    expect(readerKey("ArrowRight", 4, 6)).toBe(5);
    expect(readerKey("ArrowRight", 5, 6)).toBe(5);
    expect(readerKey("ArrowLeft", 0, 6)).toBe(0);
    expect(readerKey("ArrowDown", 3, 6)).toBe(2);
    expect(readerKey("ArrowUp", 3, 6)).toBe(4);
    expect(readerKey("Home", 3, 6)).toBe(0);
    expect(readerKey("End", 2, 6)).toBe(5);
  });

  it("Escape and the other keys are not a step", () => {
    expect(readerKey("Escape", 2, 6)).toBeUndefined();
    expect(readerKey("Enter", 2, 6)).toBeUndefined();
  });
});

describe("a reader that also reads all of them (Rapports)", () => {
  const all = { all: true };
  it("arrows step; past the last, End or Escape come back to all; Home goes first", () => {
    expect(readerKey("ArrowLeft", null, 6, all)).toBe(5);
    expect(readerKey("ArrowRight", null, 6, all)).toBeNull();
    expect(readerKey("ArrowRight", 4, 6, all)).toBe(5);
    expect(readerKey("ArrowRight", 5, 6, all)).toBeNull();
    expect(readerKey("ArrowLeft", 0, 6, all)).toBe(0);
    expect(readerKey("ArrowDown", 3, 6, all)).toBe(2);
    expect(readerKey("ArrowUp", 3, 6, all)).toBe(4);
    expect(readerKey("Home", null, 6, all)).toBe(0);
    expect(readerKey("End", 2, 6, all)).toBeNull();
    expect(readerKey("Escape", 2, 6, all)).toBeNull();
    expect(readerKey("Enter", 2, 6, all)).toBeUndefined();
  });

  it("a tap on the month read comes back to all; another reads it", () => {
    expect(readerTap(3, 3)).toBeNull();
    expect(readerTap(3, 2)).toBe(2);
    expect(readerTap(null, 2)).toBe(2);
  });
});

// A tap or drag on the reader's columns (Reader's pointer handlers).
describe("a tap or drag on the columns", () => {
  const rest = { index: 12, initial: 12, moved: false, canClear: false };
  it("À venir with no month read: a tap on the resting 13th column reads it", () => {
    expect(readerPoint(12, rest)).toBe(12);
    expect(readerPoint(12, { ...rest, moved: true })).toBe(12);
  });

  it("Abonnements with no month selected: a tap on the first month reads it", () => {
    expect(
      readerPoint(0, { index: 0, initial: 0, moved: false, canClear: false }),
    ).toBe(0);
  });

  it("the month read tapped again goes back to rest; another month is read", () => {
    const read = { index: 4, initial: 4, moved: false, canClear: true };
    expect(readerPoint(4, read)).toBe("clear");
    expect(readerPoint(2, read)).toBe(2);
    expect(readerPoint(4, { ...read, moved: true })).toBe(4);
  });

  it("Rapports: a drag or tap on the month already read isn't read twice", () => {
    const all = { all: true, initial: 3, canClear: true };
    expect(readerPoint(3, { ...all, index: 3, moved: true })).toBeUndefined();
    expect(readerPoint(3, { ...all, index: 3, moved: false })).toBe("clear");
    expect(readerPoint(2, { ...all, index: 3, moved: true })).toBe(2);
    expect(
      readerPoint(2, {
        all: true,
        index: null,
        initial: null,
        moved: false,
        canClear: false,
      }),
    ).toBe(2);
  });
});
