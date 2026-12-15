// The sizes the keyboard changes (patterns § Keyboard and IME): a sheet's
// scroll area shrinks to what is left above the keyboard, and the keyboard's
// height (edge to edge, it covers the navigation bar) replaces the bottom
// inset rather than adding to it.
import { space } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import {
  fieldClearance,
  infoSheetCap,
  keyboardExtraSpace,
  revealOffset,
  SHEET_BOTTOM,
  SHEET_CHROME,
  SHEET_HANDLE,
  sheetChrome,
  sheetExpandsFor,
  sheetMaxHeight,
  sheetWidth,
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

// Compose pads a sheet's content for the navigation bar and the keyboard
// itself: a sheet that added the inset again left a navigation bar's height
// empty under its button (seen on the emulator, owner round 3).
describe("SHEET_BOTTOM", () => {
  it("is space.4: the insets are Compose's", () => {
    expect(SHEET_BOTTOM).toBe(space[4]);
  });
});

// `matchContents` bounds a sheet's height only: without a width, its content
// was as wide as its widest row, and a 40-character name pushed its amount
// off the screen, at 100 % too (owner round 3, item 2).
describe("sheetWidth", () => {
  it("is the window's on a phone", () => {
    expect(sheetWidth(412)).toBe(412);
  });

  it("stops at Material's 640 on a wide window", () => {
    expect(sheetWidth(892)).toBe(640);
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

// A sheet that isn't a form (InfoSheet, owner round 3 item 2). The owner's
// phone: 892 high, a 24 status bar, 48 of three-button navigation. The month
// list was about 40 too tall there with _Revenir à ce mois-ci_ on screen.
describe("infoSheetCap", () => {
  const phone = { window: 892, top: 24, bottom: 48 };

  it("title, content, footer and handle stay under the status bar", () => {
    const content = infoSheetCap({ ...phone, title: 80, footer: 64 });
    const sheet = SHEET_HANDLE + 80 + content + 64 + space[4] + phone.bottom;
    expect(content).toBeGreaterThan(0);
    expect(sheet).toBeLessThanOrEqual(phone.window - phone.top);
  });

  it("gives the content the footer's room when there is none", () => {
    const without = infoSheetCap({ ...phone, title: 80, footer: null });
    const footed = infoSheetCap({ ...phone, title: 80, footer: 64 });
    expect(without - footed).toBe(64);
  });

  it("uses the estimate until the title and the footer are measured", () => {
    const estimate = sheetMaxHeight({
      ...phone,
      chrome: SHEET_CHROME,
      keyboard: 0,
    });
    expect(infoSheetCap({ ...phone, title: 0, footer: null })).toBe(estimate);
    expect(infoSheetCap({ ...phone, title: 80, footer: 0 })).toBe(estimate);
  });

  it("is never negative: a title taller than the screen", () => {
    expect(infoSheetCap({ ...phone, title: 900, footer: 64 })).toBe(0);
  });
});
