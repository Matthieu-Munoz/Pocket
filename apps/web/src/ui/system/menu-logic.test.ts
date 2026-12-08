import { describe, expect, it } from "vitest";
import { nextMenuIndex } from "./menu-logic";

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
