// The sizes the keyboard changes (patterns § Keyboard and IME): a sheet's
// scroll area shrinks to what is left above the keyboard, and the keyboard's
// height (edge to edge, it covers the navigation bar) replaces the bottom
// inset rather than adding to it.
import { space } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import {
  fieldClearance,
  keyboardExtraSpace,
  revealOffset,
  SHEET_CHROME,
  SHEET_HANDLE,
  sheetBottomPadding,
  sheetChrome,
  sheetExpandsFor,
  sheetMaxHeight,
  supportingRoom,
} from "./keyboard";

// A screen's scroll view: the focused field ends space.4 above the keyboard,
// or above the pinned bar riding on it. The bar's own bottom inset (its
// padding for the navigation bar) sits behind the keyboard, so only the rest
// of the bar counts.
describe("fieldClearance", () => {
  it("with no pinned bar, is space.4", () => {
    expect(fieldClearance({ bar: 0, bottom: 48 })).toBe(space[4]);
  });

  it("with a pinned bar, adds the bar less its bottom inset", () => {
    expect(fieldClearance({ bar: 120, bottom: 48 })).toBe(space[4] + 72);
  });

  it("never counts a bar shorter than the inset as negative", () => {
    expect(fieldClearance({ bar: 20, bottom: 48 })).toBe(space[4]);
  });

  // Round 2 item 4: _du mois_ under _Prélevé le_ was cut by the pinned
  // Enregistrer. The keyboard-aware view sees only the input, so the room
  // for the line under it (supporting text or error) is part of the offset.
  it("keeps the line under the field above the bar too", () => {
    expect(fieldClearance({ bar: 120, bottom: 48, below: 20 })).toBe(
      space[4] + 72 + 20,
    );
  });
});

describe("supportingRoom", () => {
  it("is space.1 and one bodySmall line", () => {
    expect(supportingRoom(1)).toBe(space[1] + 16);
  });

  it("grows with the font scale", () => {
    expect(supportingRoom(2)).toBe(space[1] + 32);
  });
});

// The room the scroll view adds at its end while the keyboard is up, beyond
// the keyboard's height: under a pinned bar the scroll view already stops at
// the bar, whose bottom inset the keyboard covers.
describe("keyboardExtraSpace", () => {
  it("is 0 with no pinned bar", () => {
    expect(keyboardExtraSpace({ bar: 0, bottom: 48 })).toBe(0);
  });

  it("takes the bottom inset off with a pinned bar", () => {
    expect(keyboardExtraSpace({ bar: 120, bottom: 48 })).toBe(-48);
  });
});

// A sheet's focused field, once its scroll area has shrunk above the
// keyboard: scrolled just enough to show it whole, space.4 clear of the
// area's edge; left alone when it shows already.
describe("revealOffset", () => {
  const view = { y: 200, height: 300 };

  it("leaves a field that shows whole alone", () => {
    expect(
      revealOffset({ field: { y: 250, height: 56 }, view, offset: 0 }),
    ).toBeNull();
  });

  it("scrolls a field below the area up to end space.4 above its bottom", () => {
    // Field ends at 560, the area at 500: 60 + 16 more.
    expect(
      revealOffset({ field: { y: 504, height: 56 }, view, offset: 40 }),
    ).toBe(40 + 60 + space[4]);
  });

  it("scrolls a field that touches the area's bottom edge clear of it", () => {
    // Field ends at 498, 2 short of the edge: 14 more.
    expect(
      revealOffset({ field: { y: 442, height: 56 }, view, offset: 0 }),
    ).toBe(14);
  });

  it("scrolls a field above the area down to start space.4 below its top", () => {
    expect(
      revealOffset({ field: { y: 150, height: 56 }, view, offset: 120 }),
    ).toBe(120 - 50 - space[4]);
  });

  it("never scrolls above the top", () => {
    expect(
      revealOffset({ field: { y: 190, height: 56 }, view, offset: 5 }),
    ).toBe(0);
  });
});

// The sheet rides on the keyboard (Compose lifts it): its button needs the
// navigation bar's room only while the keyboard is down.
describe("sheetBottomPadding", () => {
  it("is space.4 above the navigation bar with no keyboard", () => {
    expect(sheetBottomPadding({ bottom: 48, keyboard: 0 })).toBe(space[4] + 48);
  });

  it("is space.4 above the keyboard", () => {
    expect(sheetBottomPadding({ bottom: 48, keyboard: 300 })).toBe(space[4]);
  });
});

describe("sheetMaxHeight", () => {
  const base = { window: 780, top: 24, bottom: 48, chrome: 320 };

  it("with no keyboard, is the window less both insets and the chrome", () => {
    expect(sheetMaxHeight({ ...base, keyboard: 0 })).toBe(780 - 24 - 48 - 320);
  });

  it("with the keyboard up, the keyboard replaces the bottom inset", () => {
    expect(sheetMaxHeight({ ...base, keyboard: 300 })).toBe(
      780 - 24 - 320 - 300,
    );
  });

  it("never goes below 0", () => {
    expect(sheetMaxHeight({ ...base, keyboard: 600 })).toBe(0);
    expect(sheetMaxHeight({ ...base, chrome: 900, keyboard: 0 })).toBe(0);
  });
});

// At 200 % a sheet's title and what sits with its button (help text, a
// _Supprimer_ link) outgrew the fixed estimate, and the button went under
// the keyboard: the chrome is the drag handle plus what was measured, and
// the estimate stands in only until then.
describe("sheetChrome", () => {
  it("is the drag handle, the measured title and action, and the padding", () => {
    expect(sheetChrome({ title: 64, action: 220, padding: 16 })).toBe(
      SHEET_HANDLE + 64 + 220 + 16,
    );
  });

  it("is the estimate before the title or action is measured", () => {
    expect(sheetChrome({ title: 0, action: 220, padding: 16 })).toBe(
      SHEET_CHROME,
    );
    expect(sheetChrome({ title: 64, action: 0, padding: 16 })).toBe(
      SHEET_CHROME,
    );
  });
});

// A sheet that opens half way (a long list) stays half way when the keyboard
// comes up: Compose pads its content for the keyboard without lifting it, so
// the search field went under the keyboard at 200 %. It expands instead.
describe("sheetExpandsFor", () => {
  it("expands a half-open sheet once the keyboard is up", () => {
    expect(sheetExpandsFor({ partial: true, keyboard: 300 })).toBe(true);
  });

  it("leaves it with the keyboard down", () => {
    expect(sheetExpandsFor({ partial: true, keyboard: 0 })).toBe(false);
  });

  it("leaves a sheet that always opens in full", () => {
    expect(sheetExpandsFor({ partial: false, keyboard: 300 })).toBe(false);
  });
});
