import { readFileSync } from "node:fs";
import { POCKET_GLYPH } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { MARK_BAR, MARK_BODY, MARK_VIEWBOX } from "./mark";

const splash = readFileSync(
  new URL("../../../assets/brand/splash-icon.svg", import.meta.url),
  "utf8",
);

describe("pocket mark", () => {
  it("is the generated glyph, split into the bar then the body", () => {
    expect(MARK_BAR).toMatch(/^M.*Z$/);
    expect(MARK_BODY).toMatch(/^M.*Z$/);
    expect(`${MARK_BAR}${MARK_BODY}`).toBe(POCKET_GLYPH.d);
    expect(MARK_VIEWBOX).toBe(POCKET_GLYPH.viewBox);
  });

  it("draws the same shapes as the app icon's splash image", () => {
    expect(splash).toContain(`d="${MARK_BAR}"`);
    expect(splash).toContain(`d="${MARK_BODY}"`);
  });
});
