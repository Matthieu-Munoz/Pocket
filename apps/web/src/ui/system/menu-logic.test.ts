import { describe, expect, it } from "vitest";
import { focusOnOpen, nextMenuIndex, typeAheadIndex } from "./menu-logic";

describe("menu keyboard", () => {
  it("moves with arrows, wraps, and jumps with Home/End", () => {
    expect(nextMenuIndex("ArrowDown", 0, 3)).toBe(1);
    expect(nextMenuIndex("ArrowDown", 2, 3)).toBe(0);
    expect(nextMenuIndex("ArrowUp", 0, 3)).toBe(2);
    expect(nextMenuIndex("Home", 2, 3)).toBe(0);
    expect(nextMenuIndex("End", 0, 3)).toBe(2);
    expect(nextMenuIndex("a", 0, 3)).toBeNull();
    expect(nextMenuIndex("ArrowDown", -1, 3)).toBe(0);
  });
});

describe("menu type-ahead (system-components § Menus: jumps by first letter)", () => {
  const labels = ["Monter", "Descendre", "Modifier", "Archiver", "Supprimer"];

  it("moves to the next item starting with the letter, wrapping", () => {
    expect(typeAheadIndex("m", 0, labels)).toBe(2);
    expect(typeAheadIndex("m", 2, labels)).toBe(0);
    expect(typeAheadIndex("S", -1, labels)).toBe(4);
  });

  it("ignores accents and case, and returns null without a match or for non-letters", () => {
    expect(typeAheadIndex("e", 0, ["Monter", "Éditer"])).toBe(1);
    expect(typeAheadIndex("z", 0, labels)).toBeNull();
    expect(typeAheadIndex("ArrowDown", 0, labels)).toBeNull();
    expect(typeAheadIndex(" ", 0, labels)).toBeNull();
  });
});

describe("focus on open (WC3; APG menu button: the first item on every open)", () => {
  it("draws the ring only when the keyboard opened it", () => {
    expect(focusOnOpen(true)).toEqual({ focusVisible: true });
    expect(focusOnOpen(false)).toEqual({ focusVisible: false });
  });
});
