import { describe, expect, it } from "vitest";
import { fieldLook, pocketPath, pressLook } from "./index";

describe("pocketPath", () => {
  it("draws the brand pocket for a 100 × 100 square", () => {
    expect(
      pocketPath({ width: 100, height: 100, topRadius: 14.142, depth: 50 }),
    ).toBe(
      "M14.142 0L85.858 0A14.142 14.142 0 0 1 100 14.142L100 50A50 50 0 0 1 50 100A50 50 0 0 1 0 50L0 14.142A14.142 14.142 0 0 1 14.142 0Z",
    );
  });

  it("draws a shallow pocket card", () => {
    expect(
      pocketPath({ width: 300, height: 160, topRadius: 16, depth: 40 }),
    ).toBe(
      "M16 0L284 0A16 16 0 0 1 300 16L300 120A150 40 0 0 1 150 160A150 40 0 0 1 0 120L0 16A16 16 0 0 1 16 0Z",
    );
  });

  it("clamps a depth deeper than the room under the corners", () => {
    expect(
      pocketPath({ width: 40, height: 40, topRadius: 8, depth: 100 }),
    ).toBe(
      "M8 0L32 0A8 8 0 0 1 40 8L40 8A20 32 0 0 1 20 40A20 32 0 0 1 0 8L0 8A8 8 0 0 1 8 0Z",
    );
  });
});

describe("fieldLook", () => {
  const base = { focused: false, error: false, disabled: false };
  it("rests on the field border", () => {
    expect(fieldLook(base)).toEqual({
      border: "fieldBorder",
      borderWidth: 1.5,
      halo: null,
      label: "onSurface",
    });
  });
  it("darkens the border on hover", () => {
    expect(fieldLook({ ...base, hovered: true }).border).toBe(
      "onSurfaceVariant",
    );
  });
  it("turns Encre with a halo when focused", () => {
    expect(fieldLook({ ...base, focused: true })).toEqual({
      border: "primary",
      borderWidth: 2,
      halo: "focusHalo",
      label: "primary",
    });
  });
  it("keeps the label ink in error", () => {
    expect(fieldLook({ ...base, error: true })).toEqual({
      border: "error",
      borderWidth: 2,
      halo: null,
      label: "onSurface",
    });
  });
  it("keeps the error border when focused in error", () => {
    expect(fieldLook({ ...base, focused: true, error: true })).toEqual({
      border: "error",
      borderWidth: 2,
      halo: "errorContainer",
      label: "onSurface",
    });
  });
  it("drops everything when disabled", () => {
    expect(
      fieldLook({ focused: true, hovered: true, error: true, disabled: true }),
    ).toEqual({
      border: "none",
      borderWidth: 0,
      halo: null,
      label: "disabled",
    });
  });
});

describe("pressLook", () => {
  const at = { pressed: false, disabled: false, reducedMotion: false };
  it("sits primary buttons on the primary base", () => {
    expect(pressLook({ ...at, variant: "primary" })).toEqual({
      offset: 0,
      base: "pressBasePrimary",
      animate: true,
    });
  });
  it("presses down by the press depth", () => {
    expect(pressLook({ ...at, variant: "primary", pressed: true }).offset).toBe(
      3,
    );
  });
  it("uses the right base per variant", () => {
    expect(pressLook({ ...at, variant: "secondary" }).base).toBe(
      "pressBaseSecondary",
    );
    expect(pressLook({ ...at, variant: "key" }).base).toBe("pressBaseKey");
    expect(pressLook({ ...at, variant: "keySave" }).base).toBe(
      "pressBasePrimary",
    );
    expect(pressLook({ ...at, variant: "add" }).base).toBe("pressBasePrimary");
  });
  it("leaves tonal and text buttons flat", () => {
    expect(pressLook({ ...at, variant: "tonal", pressed: true })).toEqual({
      offset: 0,
      base: null,
      animate: false,
    });
    expect(
      pressLook({ ...at, variant: "text", pressed: true }).base,
    ).toBeNull();
  });
  it("flattens disabled buttons", () => {
    expect(
      pressLook({ ...at, variant: "primary", pressed: true, disabled: true }),
    ).toEqual({ offset: 0, base: null, animate: false });
  });
  it("shows the pressed position without travel under reduced motion", () => {
    expect(
      pressLook({ ...at, variant: "add", pressed: true, reducedMotion: true }),
    ).toEqual({ offset: 3, base: "pressBasePrimary", animate: false });
  });
});
