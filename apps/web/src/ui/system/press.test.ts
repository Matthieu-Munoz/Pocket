import { pressLook } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { pressClasses } from "./press";

const at = { pressed: false, disabled: false, reducedMotion: false };
const classes = (s: string) => s.split(" ").filter(Boolean);

describe("pressClasses", () => {
  it("puts a primary button on the primary base, animated", () => {
    expect(
      classes(pressClasses(pressLook({ ...at, variant: "primary" }))),
    ).toEqual(["press", "press-base-primary", "press-animate"]);
  });

  it("names the secondary and key bases", () => {
    expect(pressClasses(pressLook({ ...at, variant: "secondary" }))).toContain(
      "press-base-secondary",
    );
    expect(pressClasses(pressLook({ ...at, variant: "key" }))).toContain(
      "press-base-key",
    );
    expect(pressClasses(pressLook({ ...at, variant: "keySave" }))).toContain(
      "press-base-primary",
    );
  });

  it("has no base without one", () => {
    expect(pressClasses(pressLook({ ...at, variant: "tonal" }))).toBe("");
    expect(pressClasses(pressLook({ ...at, variant: "text" }))).toBe("");
    expect(
      pressClasses(pressLook({ ...at, variant: "primary", disabled: true })),
    ).toBe("");
  });

  it("drops the transition when the look doesn't animate", () => {
    const look = pressLook({ ...at, variant: "add", reducedMotion: true });
    expect(classes(pressClasses(look))).not.toContain("press-animate");
    expect(classes(pressClasses(look))).toContain("press");
  });

  it("holds the object down when the look is pressed", () => {
    expect(
      classes(
        pressClasses(pressLook({ ...at, variant: "primary", pressed: true })),
      ),
    ).toContain("press-down");
    expect(
      classes(pressClasses(pressLook({ ...at, variant: "primary" }))),
    ).not.toContain("press-down");
  });
});
