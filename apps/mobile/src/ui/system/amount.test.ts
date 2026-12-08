import { describe, expect, it } from "vitest";
import { amountInputText, readAmountInput } from "./amount";

describe("amountInputText", () => {
  it("writes cents as editable text, no grouping, no €", () => {
    expect(amountInputText(78565)).toBe("785,65");
    expect(amountInputText(15500)).toBe("155");
    expect(amountInputText(123456)).toBe("1234,56");
    expect(amountInputText(-1240)).toBe("-12,40");
    expect(amountInputText(null)).toBe("");
  });
});

describe("readAmountInput", () => {
  it("reads the text as integer cents", () => {
    expect(readAmountInput("785,65")).toEqual({ cents: 78565 });
    expect(readAmountInput("12.5")).toEqual({ cents: 1250 });
  });

  it("explains what's wrong, in 09-content's words", () => {
    expect(readAmountInput("")).toEqual({ error: "Indique un montant" });
    expect(readAmountInput("12,345")).toEqual({
      error: "Deux chiffres après la virgule au maximum",
    });
    expect(readAmountInput("0")).toEqual({
      error: "Le montant doit être supérieur à 0",
    });
    expect(readAmountInput("100000000")).toEqual({
      error: "Montant trop élevé",
    });
  });

  it("allows zero or negative amounts when the form does", () => {
    expect(readAmountInput("0", { allowZero: true })).toEqual({ cents: 0 });
    expect(readAmountInput("-12,40", { allowNegative: true })).toEqual({
      cents: -1240,
    });
  });
});
