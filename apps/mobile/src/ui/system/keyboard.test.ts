// The sizes the keyboard changes (patterns § Keyboard and IME): a sheet's
// scroll area shrinks to what is left above the keyboard, and the keyboard's
// height (edge to edge, it covers the navigation bar) replaces the bottom
// inset rather than adding to it.
import { space } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import {
  fieldClearance,
  fieldRoom,
  infoSheetCap,
  keepRevealed,
  keyboardExtraSpace,
  revealField,
  revealOffset,
  SHEET_BOTTOM,
  SHEET_CHROME,
  SHEET_HANDLE,
  SHEET_TOP,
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
// keyboard: scrolled just enough to show it whole, its label over it, clear
// of the area's edges; left alone when it shows already. The field's place is
// the one in the content, which no scrolling changes.
describe("revealOffset", () => {
  const at = (
    y: number,
    offset: number,
    over: {
      height?: number;
      view?: number;
      above?: number;
      below?: number;
    } = {},
  ) =>
    revealOffset({
      field: { y, height: over.height ?? 56 },
      view: over.view ?? 300,
      offset,
      above: over.above ?? space[4],
      below: over.below ?? space[4],
    });

  it("leaves a field that shows whole alone", () => {
    expect(at(50, 0)).toBeNull();
  });

  it("scrolls a field below the area up to end space.4 above its bottom", () => {
    expect(at(344, 40)).toBe(344 + 56 + space[4] - 300);
  });

  it("scrolls a field that touches the area's bottom edge clear of it", () => {
    // Where Android's own scroll leaves it: whole, its border on the edge.
    expect(at(244, 0)).toBe(space[4]);
  });

  it("scrolls a field above the area down to start space.4 below its top", () => {
    expect(at(150, 200)).toBe(150 - space[4]);
  });

  it("keeps the label over the field in view", () => {
    expect(at(150, 130, { above: 32 })).toBe(150 - 32);
  });

  // _Ne compte pas dans le budget._ was cut by the button under it.
  it("keeps the line under the field in view", () => {
    expect(at(244, 0, { below: 28 })).toBe(28);
  });

  it("never scrolls above the top", () => {
    expect(at(8, 20)).toBe(0);
    expect(at(8, 0)).toBeNull();
  });

  it("takes less than half a dp for the same place", () => {
    expect(at(244, space[4] - 0.4)).toBeNull();
  });

  it("with no room for the gaps, shows the field whole between them", () => {
    // 56 in 64: 4 over it, 4 under it, as the gaps are even.
    expect(at(200, 0, { view: 64 })).toBe(196);
    expect(at(200, 196, { view: 64 })).toBeNull();
  });

  it("starts a field taller than the area at its top", () => {
    expect(at(200, 0, { height: 240, view: 200 })).toBe(200);
  });

  it("leaves such a field where Android put it for the caret", () => {
    expect(at(200, 230, { height: 240, view: 200 })).toBeNull();
    expect(at(200, 300, { height: 240, view: 200 })).toBe(240);
  });
});

describe("fieldRoom", () => {
  it("over the input: the label's line, space.2 under it, the box's space.1", () => {
    expect(fieldRoom(1).above).toBe(20 + space[2] + space[1]);
    expect(fieldRoom(2).above).toBe(40 + space[2] + space[1]);
  });

  it("under it: the box's space.1, the supporting line, space.1 more", () => {
    expect(fieldRoom(1).below).toBe(supportingRoom(1) + space[2]);
    expect(fieldRoom(2).below).toBe(supportingRoom(2) + space[2]);
  });
});

/**
 * A scroll view and its field as React Native measures them: the field's
 * place in the window follows `layout` (the shadow tree's offset), which can
 * be ahead of the last scroll event (`event`).
 */
function fakeScroll(p: { fieldY: number; view: number; content: number }) {
  const s = {
    layout: 0,
    calls: [] as number[],
    view: {
      getInnerViewRef: () => "content",
      measureInWindow: (done: Measured) => done(0, 48, 412, p.view),
      scrollTo: ({ y }: { y: number }) => {
        s.calls.push(y);
        s.layout = Math.max(0, Math.min(y, p.content - p.view));
      },
    },
    field: {
      measureLayout: (_to: string, done: Measured) =>
        done(16, p.fieldY, 380, 48),
      measureInWindow: (done: Measured) =>
        done(16, 48 + p.fieldY - s.layout, 380, 48),
    },
    /** What shows under the field, its place on screen. */
    under: () => p.view - (p.fieldY + 48 - s.layout),
  };
  return s;
}
type Measured = (x: number, y: number, w: number, h: number) => void;

// The owner's phone: _Plus d’options_ opened on _Étiquettes_, its field cut
// above _Terminé_ (owner round 3). The figures are the emulator's.
describe("revealField", () => {
  const phone = { fieldY: 194.3, view: 211, content: 648 };

  it("scrolls the field clear of the edge", () => {
    const s = fakeScroll(phone);
    revealField({ view: s.view, field: s.field, above: 32, below: space[4] });
    expect(s.under()).toBeCloseTo(space[4]);
  });

  it("is right when the scroll view moved and said nothing yet", () => {
    // It had moved by 27.4 with no scroll event: the target, worked out from
    // the event's 0, left the field 11 under the edge.
    const s = fakeScroll(phone);
    s.layout = 27.4;
    revealField({ view: s.view, field: s.field, above: 32, below: space[4] });
    expect(s.under()).toBeCloseTo(space[4]);
  });

  it("does nothing with no field, or a field that shows whole", () => {
    const s = fakeScroll({ ...phone, view: 535 });
    revealField({ view: s.view, field: s.field, above: 32, below: space[4] });
    revealField({ view: s.view, field: null, above: 32, below: space[4] });
    revealField({ view: null, field: s.field, above: 32, below: space[4] });
    expect(s.calls).toEqual([]);
  });
});

// As its scroll area shrinks, Android scrolls the focused field in by itself
// for 250 ms, to the very edge: over our scroll, whichever ends last wins.
describe("keepRevealed", () => {
  it("checks again until Android's own scroll is over", () => {
    vi.useFakeTimers();
    const s = fakeScroll({ fieldY: 194.3, view: 211, content: 648 });
    keepRevealed(() =>
      revealField({ view: s.view, field: s.field, above: 32, below: space[4] }),
    );
    vi.advanceTimersByTime(200);
    s.layout = 31.2; // Android's last frame.
    expect(s.under()).toBeLessThan(1);
    vi.advanceTimersByTime(2000);
    expect(s.under()).toBeCloseTo(space[4]);
    vi.useRealTimers();
  });

  // Opened on a busy phone, one time in ten: Android's scroll ended after
  // the last check, and the field stayed cut for good.
  it("checks again after a scroll that comes late", () => {
    vi.useFakeTimers();
    const s = fakeScroll({ fieldY: 194.3, view: 211, content: 648 });
    const following = keepRevealed(() =>
      revealField({
        view: s.view,
        field: s.field,
        above: 32,
        below: space[4],
      }),
    );
    vi.advanceTimersByTime(1500);
    s.layout = 31.2;
    following.moved();
    vi.advanceTimersByTime(1000);
    expect(s.under()).toBeCloseTo(space[4]);
    vi.useRealTimers();
  });

  it("lets later scrolls be: TalkBack's, going through the fields", () => {
    vi.useFakeTimers();
    const reveal = vi.fn();
    const following = keepRevealed(reveal);
    vi.advanceTimersByTime(10_000);
    const calls = reveal.mock.calls.length;
    following.moved();
    vi.advanceTimersByTime(5000);
    expect(reveal).toHaveBeenCalledTimes(calls);
    vi.useRealTimers();
  });

  it("stays stopped, whatever moves after", () => {
    vi.useFakeTimers();
    const reveal = vi.fn();
    const following = keepRevealed(reveal);
    following.cancel();
    following.moved();
    vi.advanceTimersByTime(5000);
    expect(reveal).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("starts at once, ends within a second, and a cancel stops it", () => {
    vi.useFakeTimers();
    const reveal = vi.fn();
    keepRevealed(reveal);
    expect(reveal).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    const calls = reveal.mock.calls.length;
    expect(calls).toBeGreaterThan(2);
    vi.advanceTimersByTime(5000);
    expect(reveal).toHaveBeenCalledTimes(calls);
    const dragged = vi.fn();
    keepRevealed(dragged).cancel();
    vi.advanceTimersByTime(5000);
    expect(dragged).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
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

  // With no gap the sheet stopped behind the status bar, higher one time
  // than the next (seen on the emulator: 21 to 38 px, for a bar of 63).
  it("with no keyboard, is the window less both insets, the gap and the chrome", () => {
    expect(SHEET_TOP).toBe(space[2]);
    expect(sheetMaxHeight({ ...base, keyboard: 0 })).toBe(
      780 - 24 - SHEET_TOP - 48 - 320,
    );
  });

  it("with the keyboard up, the keyboard replaces the bottom inset", () => {
    expect(sheetMaxHeight({ ...base, keyboard: 300 })).toBe(
      780 - 24 - SHEET_TOP - 320 - 300,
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

  // Add's pickers: their search field is up with the keyboard.
  it("ends above the keyboard when it is up", () => {
    const content = infoSheetCap({
      ...phone,
      title: 140,
      footer: null,
      keyboard: 336,
    });
    expect(content).toBe(
      892 - 24 - SHEET_TOP - 336 - SHEET_HANDLE - 140 - space[4],
    );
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
