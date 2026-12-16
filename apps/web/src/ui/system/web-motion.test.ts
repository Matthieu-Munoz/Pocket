import { afterEach, expect, it, vi } from "vitest";
import { clockValue } from "./motion-clock";

afterEach(() => vi.unstubAllGlobals());

it.each([
  [".193s", 193],
  ["0.165s", 165],
  ["1s", 1000],
  ["20ms", 20],
  ["8", 8],
])(
  "normalizes the shipped token %s to the animation clock",
  (css, expected) => {
    vi.stubGlobal("document", { documentElement: {} });
    vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => css }));
    expect(clockValue(`--value-${css}`)).toBe(expected);
  },
);
