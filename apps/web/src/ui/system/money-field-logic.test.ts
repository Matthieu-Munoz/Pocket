import { describe, expect, it } from "vitest";
import {
  formatMoneyInput,
  readMoneyInput,
  restingMoneyText,
} from "./money-field-logic";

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

describe("restingMoneyText (AS-25, RC30: grouped at rest, as read-only amounts)", () => {
  it("groups the thousands once the field is left", () => {
    expect(restingMoneyText("2400")).toBe("2 400");
    expect(restingMoneyText(formatMoneyInput(240000))).toBe("2 400");
    expect(restingMoneyText("1234,5")).toBe("1 234,50");
    expect(restingMoneyText("-12,4")).toBe("\u221212,40");
    expect(restingMoneyText("35")).toBe("35");
  });

  it("leaves what it can't read as typed, and reads its own text back", () => {
    expect(restingMoneyText("")).toBe("");
    expect(restingMoneyText("12,345")).toBe("12,345");
    expect(restingMoneyText("abc")).toBe("abc");
    expect(readMoneyInput(restingMoneyText("2400"))).toEqual({ cents: 240000 });
  });
});

it("reads the complete pasted amount without merging adjacent cells", () => {
  expect(readMoneyInput("€1,234.56")).toEqual({ cents: 123456 });
  expect(readMoneyInput("1\t234")).toEqual({ error: "Indique un montant" });
});
