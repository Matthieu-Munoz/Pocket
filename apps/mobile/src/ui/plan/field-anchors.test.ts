import { describe, expect, it } from "vitest";
import { focusOf, revealOffset } from "./field-anchors";

// An invalid save (patterns R14) brings the first field to fix into view: a
// required _Reçu le_ below the fold used to leave Enregistrer doing nothing
// visible.
describe("revealOffset", () => {
  it("scrolls a field below the fold up to the top, with a margin", () => {
    // Field at 900 in the window, the scroll view starts at 64, 0 scrolled.
    expect(
      revealOffset({ fieldTop: 900, viewTop: 64, scrolled: 0, margin: 16 }),
    ).toBe(820);
  });

  it("adds what is already scrolled", () => {
    expect(
      revealOffset({ fieldTop: 300, viewTop: 64, scrolled: 500, margin: 16 }),
    ).toBe(720);
  });

  it("never asks for a negative offset (a field above the content's top)", () => {
    expect(
      revealOffset({ fieldTop: 40, viewTop: 64, scrolled: 0, margin: 16 }),
    ).toBe(0);
  });
});

describe("focusOf", () => {
  it("focuses the field's own control, the wrapper only when it has none", () => {
    // TalkBack can't focus the anchor's plain View (the F4 emulator check).
    expect(focusOf({ control: "input", wrapper: "view" })).toBe("input");
    expect(focusOf({ control: undefined, wrapper: "view" })).toBe("view");
  });
});
