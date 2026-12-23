import { describe, expect, it } from "vitest";
import { amountInputText, groupedAmountText, readAmountInput } from "./amount";

describe("amountInputText", () => {
  it("writes cents as editable text, no grouping, no €", () => {
    expect(amountInputText(78565)).toBe("785,65");
    expect(amountInputText(15500)).toBe("155");
    expect(amountInputText(123456)).toBe("1234,56");
    expect(amountInputText(-1240)).toBe("-12,40");
    expect(amountInputText(null)).toBe("");
  });
});

describe("an amount field at rest (AS-25)", () => {
  it("groups typed text as read-only amounts do, and leaves what isn't a number", () => {
    expect(groupedAmountText("2400")).toBe("2\u00a0400");
    expect(groupedAmountText("1234567,89")).toBe("1\u00a0234\u00a0567,89");
    expect(groupedAmountText("-12345")).toBe("-12\u00a0345");
    expect(groupedAmountText("785,65")).toBe("785,65");
    expect(groupedAmountText("1234,5")).toBe("1\u00a0234,5");
    expect(groupedAmountText("12.50")).toBe("12.50");
    expect(groupedAmountText("abc")).toBe("abc");
    expect(groupedAmountText("")).toBe("");
  });

  it("reads grouped text back to the same cents", () => {
    expect(readAmountInput(groupedAmountText("2400"))).toEqual({
      cents: 240000,
    });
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

it("reads the complete pasted amount without merging adjacent cells", () => {
  expect(readAmountInput("€1.234,56")).toEqual({ cents: 123456 });
  expect(readAmountInput("1\t234")).toEqual({ error: "Indique un montant" });
});
