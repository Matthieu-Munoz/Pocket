import { describe, expect, it } from "vitest";
import { listboxMove, rovingTabIndex } from "./listbox";

describe("listboxMove (aria-activedescendant listboxes, roving lists)", () => {
  it("moves one row with the arrows, without wrapping", () => {
    expect(listboxMove("ArrowDown", 0, 4)).toBe(1);
    expect(listboxMove("ArrowDown", 3, 4)).toBe(3);
    expect(listboxMove("ArrowUp", 0, 4)).toBe(0);
    expect(listboxMove("ArrowUp", 2, 4)).toBe(1);
  });

  it("jumps to the ends with Home and End, and a page with PageUp / PageDown", () => {
    expect(listboxMove("Home", 2, 30)).toBe(0);
    expect(listboxMove("End", 2, 30)).toBe(29);
    expect(listboxMove("PageDown", 2, 30)).toBe(12);
    expect(listboxMove("PageUp", 5, 30)).toBe(0);
  });

  it("leaves other keys alone", () => {
    expect(listboxMove("Tab", 2, 4)).toBeNull();
    expect(listboxMove("a", 2, 4)).toBeNull();
  });
});

describe("rovingTabIndex (R32: list-detail lists are one tab stop)", () => {
  it("gives the active row the only tab stop", () => {
    expect([0, 1, 2].map((i) => rovingTabIndex(i, 1, 3))).toEqual([-1, 0, -1]);
  });

  it("keeps a tab stop when the active row is gone", () => {
    expect([0, 1].map((i) => rovingTabIndex(i, 5, 2))).toEqual([-1, 0]);
  });
});
