import { formatMoney } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { changeDirection, shownCents } from "./cross-fade-logic";

describe("shownCents", () => {
  it("reads an amount as it is drawn, its sign and separators included", () => {
    expect(shownCents(formatMoney(123456))).toBe(123456);
    expect(shownCents(formatMoney(-4800))).toBe(-4800);
    expect(shownCents(formatMoney(4800, { sign: "ledger" }))).toBe(4800);
    expect(shownCents(formatMoney(14000, { centsMode: "hideZero" }))).toBe(
      14000,
    );
    expect(shownCents(`sur ${formatMoney(6000)}`)).toBe(6000);
  });

  it("words alone are nothing spent", () => {
    expect(shownCents("Rien dépensé")).toBe(0);
  });
});

describe("changeDirection", () => {
  it("is up when the amount grows, down when it shrinks", () => {
    expect(changeDirection("35,00 €", "42,50 €")).toBe(1);
    expect(changeDirection("42,50 €", "35,00 €")).toBe(-1);
    expect(changeDirection("−20 €", "−48 €")).toBe(-1);
    expect(changeDirection("Rien dépensé", "12,00 €")).toBe(1);
    expect(changeDirection("35 €", "35,00 €")).toBe(0);
  });
});
