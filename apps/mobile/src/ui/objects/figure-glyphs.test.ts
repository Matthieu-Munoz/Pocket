import { NBSP } from "@pocket/shared";
import { expect, it } from "vitest";
import { NNBSP, separatorSpacing } from "../pocket/separator";
import { wholeParts } from "./figure-fit";
import { figureGlyphs } from "./figure-glyphs";

it("keeps the spacing of the still account balance while the digits roll", () => {
  const euros = { fontSize: 48, letterSpacing: -1 };
  const cents = { fontSize: 26, letterSpacing: 0 };
  const amount = `1${NNBSP}482,35${NBSP}€`;
  const balance = figureGlyphs(amount, euros, cents, "balance");
  expect(balance.map((g) => g.char).join("")).toBe(amount);
  expect(balance[1]?.after).toBe(separatorSpacing(48, -1));
  expect(balance[4]?.after).toBe(-1);
  expect(balance[5]?.cents).toBe(true);
  const home = figureGlyphs(amount, euros, cents);
  expect(home[4]?.after).toBe(-4);
  expect(home.at(-2)?.char).toBe(NNBSP);
});

it("a whole figure's € is as small as cents are (the tour, before setup)", () => {
  const euros = { fontSize: 80, letterSpacing: -1 };
  const cents = { fontSize: 36, letterSpacing: 0 };
  const drawn = (text: string) =>
    figureGlyphs(text, euros, cents, "hero", wholeParts(text))
      .filter((g) => g.cents)
      .map((g) => g.char)
      .join("");
  expect(drawn(`900${NBSP}€`)).toBe(`${NNBSP}€`);
  expect(drawn(`507,85${NBSP}€`)).toBe(`,85${NNBSP}€`);
});
