import { NBSP } from "@pocket/shared";
import { expect, it } from "vitest";
import { NNBSP, separatorSpacing } from "../pocket/separator";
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
