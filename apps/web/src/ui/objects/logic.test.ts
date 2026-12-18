import { describe, expect, it } from "vitest";
import { stepsOf, zeroLabel } from "./account-path";
import { figureParts } from "./figure";
import { levelFill } from "./look";
import { draggedTo, keyPage, pageAt } from "./pager-logic";
import { orderSlips, slipAfter, stillDone } from "./slip-logic";
import { daysInTwoRows } from "./ticket-rows";

describe("the pocket's pages", () => {
  it("the row is on the page nearest its scroll", () => {
    expect(pageAt(0, 358, 2)).toBe(0);
    expect(pageAt(200, 358, 2)).toBe(1);
    expect(pageAt(900, 358, 2)).toBe(1);
    expect(pageAt(10, 0, 2)).toBe(0);
  });
  it("a mouse drag turns past 50 px, one page, never past the last", () => {
    expect(draggedTo(-50, 0, 2)).toBe(0);
    expect(draggedTo(-51, 0, 2)).toBe(1);
    expect(draggedTo(300, 1, 3)).toBe(0);
    expect(draggedTo(-300, 1, 2)).toBe(1);
  });
  it("arrow keys stop at the ends", () => {
    expect(keyPage("ArrowRight", 0, 2)).toBe(1);
    expect(keyPage("ArrowRight", 1, 2)).toBeNull();
    expect(keyPage("ArrowLeft", 0, 2)).toBeNull();
    expect(keyPage("Enter", 0, 2)).toBeNull();
  });
});

describe("the slips' order", () => {
  const all = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const ids = (first: string | null, ...done: string[]) =>
    orderSlips(
      all,
      first,
      all.filter((s) => done.includes(s.id)),
    ).map((s) => s.id);
  it("the one brought forward leads, the rest keep theirs", () => {
    expect(ids(null)).toEqual(["a", "b", "c"]);
    expect(ids("c")).toEqual(["c", "a", "b"]);
    expect(ids("gone")).toEqual(["a", "b", "c"]);
  });
  it("the ones put away aren't drawn again", () => {
    expect(ids("c", "c")).toEqual(["a", "b"]);
    expect(ids(null, "a", "b")).toEqual(["c"]);
  });
  it("done until the list reads it again: a month still short comes back", () => {
    const [a, b, c] = all;
    if (!a || !b || !c) throw new Error("no slip");
    expect(stillDone([a, b], all)).toEqual([a, b]);
    expect(stillDone([a, b], [b, c])).toEqual([b]);
    const again = [{ ...a }, b, c];
    expect(stillDone([a], again)).toEqual([]);
    expect(orderSlips(again, null, [a]).map((s) => s.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });
  it("the focus goes to the one that followed, else the one before", () => {
    const order = ["a", "b", "c"];
    expect(slipAfter(order, "b", ["a", "c"])).toBe("c");
    expect(slipAfter(order, "c", ["a", "b"])).toBe("b");
    expect(slipAfter(order, "a", ["c"])).toBe("c");
    expect(slipAfter(order, "a", [])).toBeNull();
  });
});

describe("wrapped tickets", () => {
  it("two rows hold whole days only", () => {
    expect(daysInTwoRows([[0], [0, 0], [180]])).toBeNull();
    expect(daysInTwoRows([[0], [0, 180], [180], [360], [360]])).toBe(3);
    // A day that goes on into the third row waits with it.
    expect(daysInTwoRows([[0], [180, 360], [360]])).toBe(1);
    expect(daysInTwoRows([[0, 180, 360]])).toBe(1);
  });
});

it("a path is made of steps: across, then to the balance", () => {
  expect(
    stepsOf([
      { x: 0, y: 10 },
      { x: 20, y: 40 },
    ]),
  ).toBe("M0.0 10.0H20.0V40.0");
  expect(stepsOf([])).toBe("");
});

it("the figure splits at its comma", () => {
  expect(figureParts("507,85 €")).toEqual({ euros: "507", cents: ",85 €" });
  expect(figureParts("40 €")).toEqual({ euros: "40 €", cents: "" });
});

describe("a bar's fill at its edge values (D16.3, FH-01, FH-03, FA-17)", () => {
  it("nothing spent: no nub", () => {
    expect(levelFill(0)).toEqual({
      "data-full": undefined,
      "data-some": undefined,
      style: { inlineSize: "0%" },
    });
  });
  it("2 € of 400 €: a nub, not an empty track", () => {
    expect(levelFill(2 / 400)["data-some"]).toBe(true);
    expect(levelFill(2 / 400)["data-full"]).toBeUndefined();
  });
  it("from 97 %: drawn to the end, square to the track's own end", () => {
    expect(levelFill(0.969)["data-full"]).toBeUndefined();
    expect(levelFill(0.97)).toEqual({
      "data-full": true,
      "data-some": true,
      style: { inlineSize: "100%" },
    });
    expect(levelFill(1.4).style.inlineSize).toBe("100%");
    expect(levelFill(Number.NaN)["data-some"]).toBeUndefined();
  });
});

describe("the zero line's 0 € (D16.12)", () => {
  const size = { height: 112 };
  it("above the line when the path starts under it and there is room", () => {
    expect(zeroLabel(60, { y: 90 }, size)).toEqual({ bottom: "46.4%" });
  });
  it("under it when the path starts above it, or at the very top", () => {
    expect(zeroLabel(60, { y: 20 }, size)).toEqual({ top: "53.6%" });
    expect(zeroLabel(6, { y: 90 }, size)).toEqual({ top: "5.4%" });
  });
});
