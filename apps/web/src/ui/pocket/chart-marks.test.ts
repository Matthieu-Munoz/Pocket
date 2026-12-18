import { OVER_HATCH } from "@pocket/shared";
import { hatch } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { bands, HATCH_NAMES, hatchImage, hatchStyle } from "./chart-marks";

describe("chart-marks: every hatch from its token (08-data-viz § Hatches, RC7)", () => {
  it("draws the overspend hatch exactly as LineBar always did", () => {
    expect(hatchImage("over")).toBe(
      "repeating-linear-gradient(135deg, var(--color-over) 0 2px, transparent 2px 5px)",
    );
    expect(OVER_HATCH).toMatchObject({
      angle: hatch.over.angle,
      line: hatch.over.line,
      period: hatch.over.period,
    });
  });

  it("draws the pencil hatch in pocket.pencilHatch, 1 every 5 at 135°", () => {
    expect(hatchImage("pencil")).toBe(
      "repeating-linear-gradient(135deg, var(--color-pencil-hatch) 0 1px, transparent 1px 5px)",
    );
  });

  it("draws the object hatches at −52° with their inks at their opacity", () => {
    expect(hatchImage("object")).toBe(
      "repeating-linear-gradient(-52deg, color-mix(in srgb, var(--color-on-surface) 18%, transparent) 0 1.5px, transparent 1.5px 8px)",
    );
    expect(hatchImage("objectOnBrand")).toBe(
      "repeating-linear-gradient(-52deg, color-mix(in srgb, var(--color-on-brand) 19%, transparent) 0 1.5px, transparent 1.5px 9px)",
    );
    expect(hatchImage("objectPencil")).toBe(
      "repeating-linear-gradient(-52deg, var(--color-pencil-line) 0 1.5px, transparent 1.5px 7px)",
    );
  });

  it("names every token hatch, and only those", () => {
    expect([...HATCH_NAMES].sort()).toEqual(Object.keys(hatch).sort());
  });

  it("hands React a style object", () => {
    expect(hatchStyle("over")).toEqual({ backgroundImage: hatchImage("over") });
  });

  it("bands Épargné straight across: 4px of accent, 2px of the page", () => {
    expect(bands("top")).toBe(
      "repeating-linear-gradient(to top, transparent 0 4px, var(--color-surface) 4px 6px)",
    );
    expect(bands("right")).toBe(
      "repeating-linear-gradient(to right, transparent 0 4px, var(--color-surface) 4px 6px)",
    );
  });
});
