// The editors' amount figure (audit RC9, AS-09): the locks' `.amtl`, 52 at
// rest, 42 on a narrow phone or past five characters, 30 past seven, and
// smaller again while the figure and its € would not fit the row at the
// phone's text size.
import { type } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { ENTRY_ROW, entryFigure, entryInput } from "./entry-amount";

const PHONE = { fontScale: 1, screen: 411 };
const { pocketFigure, balanceNarrow, path } = type.amount;

describe("entryFigure", () => {
  it("follows the lock's steps at 1.0", () => {
    expect(entryFigure("155", PHONE).fontSize).toBe(pocketFigure.fontSize);
    expect(entryFigure("155", PHONE).letterSpacing).toBe(
      pocketFigure.letterSpacing,
    );
    expect(entryFigure("785,65", PHONE).fontSize).toBe(balanceNarrow.fontSize);
    expect(entryFigure("2\u00a0492,15", PHONE).fontSize).toBe(path.fontSize);
  });

  it("takes the narrow step on a phone under 360 wide", () => {
    expect(entryFigure("155", { fontScale: 1, screen: 340 }).fontSize).toBe(
      balanceNarrow.fontSize,
    );
  });

  it("shrinks at large text so the figure and its € keep to the row", () => {
    const at2 = { fontScale: 2, screen: 411 };
    expect(entryFigure("155", at2).fontSize).toBe(balanceNarrow.fontSize);
    expect(entryFigure("1\u00a0234", at2).fontSize).toBe(path.fontSize);
    expect(entryFigure("12\u00a0345,6", at2).fontSize).toBe(path.fontSize);
    // A row two thirds wide (the line editor's steps beside it).
    expect(entryFigure("1234", { fontScale: 1, screen: 411 }).fontSize).toBe(
      pocketFigure.fontSize,
    );
    expect(
      entryFigure("1234", { fontScale: 1, screen: 411, share: 0.66 }).fontSize,
    ).toBe(balanceNarrow.fontSize);
  });

  it("sits on the sheet figure's row height", () => {
    expect(ENTRY_ROW).toBe(type.amount.entrySheet.lineHeight);
  });
});

describe("entryInput", () => {
  it("keeps what is typed, a point read as the comma and no grouping space", () => {
    expect(entryInput("12.5")).toBe("12,5");
    expect(entryInput("2\u00a0400")).toBe("2400");
    expect(entryInput("2 4\u202f00,5")).toBe("2400,5");
    expect(entryInput("")).toBe("");
  });
});
