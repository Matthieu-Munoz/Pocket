import { describe, expect, it } from "vitest";
import { benchAllowed } from "./bench-gate";

describe("the store bench's gate", () => {
  it("is open in a dev build", () => {
    expect(benchAllowed(true, undefined)).toBe(true);
  });

  it("is closed in a release build, unless built for the emulator bench", () => {
    expect(benchAllowed(false, undefined)).toBe(false);
    expect(benchAllowed(false, "")).toBe(false);
    expect(benchAllowed(false, "true")).toBe(false);
    expect(benchAllowed(false, "1")).toBe(true);
  });
});
