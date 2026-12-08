import { describe, expect, it } from "vitest";
import { formatMoneyInput, readMoneyInput } from "./money-field-logic";

describe("MoneyField logic", () => {
  it("shows cents as editable text: comma, no grouping, no ,00", () => {
    expect(formatMoneyInput(null)).toBe("");
    expect(formatMoneyInput(3500)).toBe("35");
    expect(formatMoneyInput(1250)).toBe("12,50");
    expect(formatMoneyInput(123456)).toBe("1234,56");
    expect(formatMoneyInput(5)).toBe("0,05");
  });

  it("round-trips through parse and format", () => {
    for (const cents of [0, 5, 50, 1250, 3500, 123456, 9_999_999_999]) {
      expect(
        readMoneyInput(formatMoneyInput(cents), { allowZero: true }),
      ).toEqual({ cents });
    }
  });

  it("returns the 09-content message for what can't be read", () => {
    expect(readMoneyInput("")).toEqual({ error: "Indique un montant" });
    expect(readMoneyInput("abc")).toEqual({ error: "Indique un montant" });
    expect(readMoneyInput("12,345")).toEqual({
      error: "Deux chiffres après la virgule au maximum",
    });
    expect(readMoneyInput("100000000")).toEqual({
      error: "Montant trop élevé",
    });
    expect(readMoneyInput("12,5")).toEqual({ cents: 1250 });
  });

  it("refuses zero and negatives unless allowed", () => {
    expect(readMoneyInput("0")).toEqual({
      error: "Le montant doit être supérieur à 0",
    });
    expect(readMoneyInput("-5")).toEqual({
      error: "Le montant doit être supérieur à 0",
    });
    expect(readMoneyInput("0", { allowZero: true })).toEqual({ cents: 0 });
    expect(readMoneyInput("-12,40", { allowNegative: true })).toEqual({
      cents: -1240,
    });
  });
});
