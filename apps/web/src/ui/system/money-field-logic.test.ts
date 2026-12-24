import { describe, expect, it } from "vitest";
import {
  formatMoneyInput,
  leftUnfinished,
  readMoneyInput,
  restingMoneyText,
  settledMoneyText,
} from "./money-field-logic";

describe("MoneyField logic", () => {
  it("left on a blank or a sign, says nothing; on what is unfinished, why", () => {
    for (const text of ["", " ", "-", "−", "12", "12+3", "12+3,", "abc"])
      expect(leftUnfinished(text)).toBeNull();
    expect(leftUnfinished("12+")).toBe("Indique un montant");
    for (const text of ["1.234", "−1.234"])
      expect(leftUnfinished(text)).toBe(
        "Deux chiffres après la virgule au maximum",
      );
  });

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

describe("a sum in a form's amount (PL-41, AC-69)", () => {
  it("reads as its total, at rest too", () => {
    expect(readMoneyInput("12+3,50")).toEqual({ cents: 1550 });
    expect(readMoneyInput("1200+45,30")).toEqual({ cents: 124530 });
    expect(restingMoneyText("1200+45,30")).toBe("1\u202f245,30");
    expect(settledMoneyText("1200+45,30")).toBe("1245,30");
  });

  it("stays as typed while it is worth nothing, and has no sign", () => {
    for (const text of ["12+", "15-2,5", "-5+10", "12,5"])
      expect(settledMoneyText(text)).toBe(text);
    expect(readMoneyInput("12+")).toEqual({ error: "Indique un montant" });
    expect(readMoneyInput("15-2,5", { allowNegative: true })).toEqual({
      error: "Indique un montant",
    });
  });
});
