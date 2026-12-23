// The editors' amount figure (audit RC9, AS-09): the locks' `.amtl`, 52 at
// rest, 42 on a narrow phone or past five characters, 30 past seven, and
// smaller again while the figure and its € would not fit the row at the
// phone's text size.
import { breakpoint, type } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { ENTRY_ROW, entryFigure, entryInput } from "./entry-amount";

const PHONE = { fontScale: 1, screen: 411 };
const { pocketFigure, balanceNarrow, path } = type.amount;

describe("entryFigure", () => {
  it("counts what is typed, not the grouping space shown at rest", () => {
    // _12 345_ at rest and _12345_ while typing are one size: focusing the
    // field doesn't resize the figure.
    for (const space of ["\u00a0", "\u202f", " "])
      expect(entryFigure(`12${space}345`, PHONE).fontSize).toBe(
        entryFigure("12345", PHONE).fontSize,
      );
    expect(entryFigure("12\u00a0345", PHONE).fontSize).toBe(
      pocketFigure.fontSize,
    );
    expect(entryFigure("1\u00a0234\u00a0567", PHONE).fontSize).toBe(
      balanceNarrow.fontSize,
    );
  });

  it("follows the lock's steps at 1.0", () => {
    expect(entryFigure("155", PHONE).fontSize).toBe(pocketFigure.fontSize);
    expect(entryFigure("155", PHONE).letterSpacing).toBe(
      pocketFigure.letterSpacing,
    );
    expect(entryFigure("785,65", PHONE).fontSize).toBe(balanceNarrow.fontSize);
    expect(entryFigure("2\u00a0492,15", PHONE).fontSize).toBe(
      balanceNarrow.fontSize,
    );
    expect(entryFigure("12\u00a0492,15", PHONE).fontSize).toBe(path.fontSize);
  });

  it("sits the lock's 52 on its 60 line (`.amtl`), not the pocket figure's 58", () => {
    expect(entryFigure("155", PHONE)).toMatchObject({
      fontSize: 52,
      lineHeight: 60,
    });
    // The smaller steps keep their own lines.
    expect(entryFigure("785,65", PHONE).lineHeight).toBe(
      balanceNarrow.lineHeight,
    );
  });

  it("takes the narrow step only below breakpoint.slim (the lock's 350)", () => {
    const at = (screen: number) =>
      entryFigure("155", { fontScale: 1, screen }).fontSize;
    expect(at(breakpoint.slim - 1)).toBe(balanceNarrow.fontSize);
    expect(at(breakpoint.slim)).toBe(pocketFigure.fontSize);
    expect(at(355)).toBe(pocketFigure.fontSize);
  });

  it("shrinks at large text so the figure and its € keep to the row", () => {
    const at2 = { fontScale: 2, screen: 411 };
    expect(entryFigure("155", at2).fontSize).toBe(balanceNarrow.fontSize);
    expect(entryFigure("1\u00a0234", at2).fontSize).toBe(path.fontSize);
    expect(entryFigure("12\u00a0345,6", at2).fontSize).toBe(path.fontSize);
    // The lock's steps already sit beside the figure: no extra step down
    // for them (the line editor's 2 400 € stays at 52).
    expect(entryFigure("2\u00a0400", PHONE).fontSize).toBe(
      pocketFigure.fontSize,
    );
  });

  it("sits on the sheet figure's row height", () => {
    expect(ENTRY_ROW).toBe(type.amount.entrySheet.lineHeight);
  });
});

describe("entryInput", () => {
  it("keeps what is typed, a point read as the comma and no grouping space", () => {
    expect(entryInput("12.5")).toBe("12,5");
    expect(entryInput("2\u00a0400")).toBe("2400");
    expect(entryInput("2 4\u202f00,5")).toBe("2 4\u202f00,5");
    expect(entryInput("")).toBe("");
  });
});

it("normalizes only valid amounts and preserves invalid input for validation", () => {
  expect(entryInput("€1.234,56")).toBe("1234,56");
  expect(entryInput("1,234.50")).toBe("1234,50");
  expect(entryInput("12 5")).toBe("12 5");
  expect(entryInput("1\t234")).toBe("1\t234");
});
