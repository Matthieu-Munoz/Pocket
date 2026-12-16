// The number settles (06-motion § The signature moment, P21): what Home's
// hero plays when its figure changes.
import type { MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  heroMotion,
  lastToRest,
  rollColumns,
  type ShownHero,
} from "./figure-motion-logic";

const DEC = "2026-12" as MonthKey;
const shown: ShownHero = {
  month: DEC,
  text: "785,65 €",
  start: 100,
  width: 200,
};
const now = (over: Partial<Parameters<typeof heroMotion>[1]> = {}) => ({
  month: DEC,
  text: "743,15 €",
  start: 100,
  width: 200,
  own: true,
  rolls: true,
  reduced: false,
  ...over,
});

describe("heroMotion", () => {
  it("rolls from the old figure after the person's own change", () => {
    expect(heroMotion(shown, now())).toEqual({
      kind: "roll",
      from: "785,65 €",
      swipe: null,
    });
  });

  it("cross-fades what a sync changed", () => {
    expect(heroMotion(shown, now({ own: false }))).toEqual({
      kind: "fade",
      from: "785,65 €",
    });
  });

  it("cross-fades under reduced motion, and where the figure doesn't roll (pencil)", () => {
    expect(heroMotion(shown, now({ reduced: true }))?.kind).toBe("fade");
    expect(heroMotion(shown, now({ rolls: false }))?.kind).toBe("fade");
  });

  it("cross-fades a change in which no digit rolls: nothing would end the roll", () => {
    const long = { ...shown, text: "1 785,65 €" };
    expect(heroMotion(long, now({ text: "785,65 €" }))?.kind).toBe("fade");
    expect(heroMotion(shown, now({ text: "−785,65 €" }))?.kind).toBe("fade");
  });

  it("plays nothing on arrival, for the same figure or another month", () => {
    expect(heroMotion(null, now())).toBeNull();
    expect(heroMotion(shown, now({ text: shown.text }))).toBeNull();
    expect(heroMotion(shown, now({ month: "2027-01" as MonthKey }))).toBeNull();
  });

  it("the swipe follows a number that gets narrower, from its old edges; a wider one takes its width at once (no digit on the blue card)", () => {
    // Start-aligned (from 600px), then centered (compact).
    expect(heroMotion(shown, now({ width: 160 }))).toMatchObject({
      swipe: { start: 0, end: -40 },
    });
    expect(heroMotion(shown, now({ start: 120, width: 160 }))).toMatchObject({
      swipe: { start: -20, end: -20 },
    });
    expect(heroMotion(shown, now({ width: 240 }))).toMatchObject({
      swipe: null,
    });
  });
});

describe("rollColumns", () => {
  it("rolls each digit that changed, counted from the right, the others still", () => {
    expect(rollColumns("785,65 €", "743,15 €")).toEqual([
      { char: "7", from: null, i: 4 },
      { char: "4", from: 8, i: 3 },
      { char: "3", from: 5, i: 2 },
      { char: ",", from: null, i: null },
      { char: "1", from: 6, i: 1 },
      { char: "5", from: null, i: 0 },
      { char: " ", from: null, i: null },
      { char: "€", from: null, i: null },
    ]);
  });

  it("a column the old figure didn't have rolls up from 0", () => {
    const [first, , second] = rollColumns("985,00 €", "1 085,00 €");
    expect(first).toEqual({ char: "1", from: 0, i: 5 });
    expect(second).toEqual({ char: "0", from: 9, i: 4 });
  });
});

describe("lastToRest", () => {
  it("is the leftmost digit that changed, cents and euros together: the roll ends with it", () => {
    expect(lastToRest(rollColumns("785,65 €", "743,15 €"))).toBe(3);
    expect(lastToRest(rollColumns("1 085,00 €", "985,50 €"))).toBe(4);
  });

  it("is a cents digit when only the cents changed", () => {
    expect(lastToRest(rollColumns("785,65 €", "785,15 €"))).toBe(1);
  });
});
