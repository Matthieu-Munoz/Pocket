import { describe, expect, it } from "vitest";
import {
  readTypedAmount,
  refusedPaste,
  settledAmountText,
  typedEntry,
} from "./typed-amount";

describe("refusedPaste", () => {
  it("only what comes in one go is a paste", () => {
    for (const [was, next] of [
      ["1.23", "1.234"],
      ["12", "12+"],
      ["12,5", "12,5,"],
      ["12,50", "12,5"],
      ["1,23", "1.234"],
      ["68", ""],
    ] as const)
      expect(refusedPaste(was, next)).toBeNull();
  });

  it("must leave an amount or a sum there, or says why not", () => {
    expect(refusedPaste("68", "12+3,50")).toBeNull();
    expect(refusedPaste("12+", "12+3,50")).toBeNull();
    expect(refusedPaste("68", "bonjour")).toBe("Indique un montant");
    expect(refusedPaste("", "12+")).toBe("Indique un montant");
    expect(refusedPaste("", "1.234")).toBe(
      "Deux chiffres après la virgule au maximum",
    );
  });
});

describe("a sum in a form's amount", () => {
  it("reads as its total, under the field's own limits", () => {
    expect(readTypedAmount("12+3,50")).toEqual({ cents: 1550 });
    expect(readTypedAmount("12+")).toEqual({ error: "Indique un montant" });
    expect(readTypedAmount("0+0")).toEqual({
      error: "Le montant doit être supérieur à 0",
    });
    expect(readTypedAmount("0+0", { allowZero: true })).toEqual({ cents: 0 });
    expect(readTypedAmount("99999999,99+1")).toEqual({
      error: "Montant trop élevé",
    });
    expect(readTypedAmount("12,345")).toEqual({
      error: "Deux chiffres après la virgule au maximum",
    });
  });

  it("gives way to its total once left", () => {
    expect(settledAmountText("1200+45,30")).toBe("1245,30");
    expect(settledAmountText("12+")).toBe("12+");
    expect(settledAmountText("12,5")).toBe("12,5");
  });
});

describe("typedEntry, the big figure key by key", () => {
  const type = (keys: string) => {
    let typed = { text: "", dot: false };
    for (const key of keys)
      typed = typedEntry(typed.text, typed.text + key, typed.dot);
    return typed.text;
  };
  it("reads a dot as the comma, until a third digit makes it a group", () => {
    expect(type("1.23")).toBe("1,23");
    expect(type("1.234")).toBe("1.234");
    expect(type("1.234,56")).toBe("1234,56");
    expect(type("12+3.5")).toBe("12+3.5");
  });
  it("never joins what a comma or a space parts", () => {
    expect(type("1,234,56")).toBe("1,234,56");
    expect(type("12 5")).toBe("12 5");
    expect(type("12 500")).toBe("12500");
  });
});
