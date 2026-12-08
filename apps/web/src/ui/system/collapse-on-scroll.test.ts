import { describe, expect, it } from "vitest";
import {
  COLLAPSE_AFTER_PX,
  type ScrollFold,
  scrollFold,
} from "./collapse-on-scroll";

const run = (ys: number[]) =>
  ys.reduce<ScrollFold>((s, y) => scrollFold(s, y), {
    collapsed: false,
    lastY: 0,
    anchorY: 0,
  });

describe("scrollFold (pocket-controls § Add button, Scroll)", () => {
  it("collapses after a scroll down of more than 8px", () => {
    expect(COLLAPSE_AFTER_PX).toBe(8);
    expect(run([4, 8]).collapsed).toBe(false);
    expect(run([4, 9]).collapsed).toBe(true);
  });

  it("expands on any scroll up", () => {
    expect(run([40, 39]).collapsed).toBe(false);
  });

  it("counts the 8px from where the scroll down started", () => {
    expect(run([40, 30, 36]).collapsed).toBe(false);
    expect(run([40, 30, 39]).collapsed).toBe(true);
  });

  it("expands at the top of the list", () => {
    expect(run([40, 0]).collapsed).toBe(false);
  });
});
