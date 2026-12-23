import { NARROW_NBSP } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  amountLabel,
  displayAmount,
  MAX_ENTRY_CENTS,
  pressKey,
  rawFromCents,
  readAddAmount,
  typeAmount,
} from "./amount";

const press = (keys: string[]) => {
  let raw = "";
  const rejected: string[] = [];
  for (const key of keys) {
    const r = pressKey(raw, key as Parameters<typeof pressKey>[1]);
    if ("raw" in r) raw = r.raw;
    else rejected.push(`${key}:${r.reject}`);
  }
  return { raw, rejected };
};

describe("pressKey (pocket-components § Keypad, input rules)", () => {
  it("builds left to right: 1, 12, 12, 12,4 12,40", () => {
    const steps: string[] = [];
    let raw = "";
    for (const key of ["1", "2", ",", "4", "0"] as const) {
      const r = pressKey(raw, key);
      if ("raw" in r) raw = r.raw;
      steps.push(raw);
    }
    expect(steps).toEqual(["1", "12", "12,", "12,4", "12,40"]);
  });

  it("refuses a third decimal and a second comma", () => {
    expect(press(["1", ",", "2", "3", "4"])).toEqual({
      raw: "1,23",
      rejected: ["4:format"],
    });
    expect(press(["1", ",", ","])).toEqual({
      raw: "1,",
      rejected: [",:format"],
    });
  });

  it("a first 0 or 00 does nothing; a first comma gives 0,", () => {
    expect(press(["0"]).rejected).toEqual(["0:format"]);
    expect(press(["00"]).rejected).toEqual(["00:format"]);
    expect(press([","]).raw).toBe("0,");
    expect(press([",", "5"]).raw).toBe("0,5");
  });

  it("0 then a digit replaces the 0", () => {
    expect(pressKey("0", "7")).toEqual({ raw: "7" });
  });

  it("00 fills as many zeros as fit", () => {
    expect(pressKey("12", "00")).toEqual({ raw: "1200" });
    expect(pressKey("12,5", "00")).toEqual({ raw: "12,50" });
    expect(pressKey("12,", "00")).toEqual({ raw: "12,00" });
    expect(pressKey("9999", "00")).toEqual({ raw: "99990" });
    expect(pressKey("12,50", "00")).toEqual({ reject: "format" });
  });

  it("caps at 99 999,99 €", () => {
    expect(pressKey("99999", "9")).toEqual({ reject: "max" });
    expect(pressKey("99999,9", "9")).toEqual({ raw: "99999,99" });
  });

  it("backspace removes one character; clear empties", () => {
    expect(pressKey("12,", "back")).toEqual({ raw: "12" });
    expect(pressKey("12,4", "back")).toEqual({ raw: "12," });
    expect(pressKey("", "back")).toEqual({ reject: "format" });
    expect(pressKey("12,4", "clear")).toEqual({ raw: "" });
  });
});

describe("typeAmount (the web amount input)", () => {
  it("takes digits, and both , and . as the comma", () => {
    expect(typeAmount("12.9")).toEqual({ raw: "12,9" });
    expect(typeAmount("12,90")).toEqual({ raw: "12,90" });
    expect(typeAmount(`1${NARROW_NBSP}250,5`)).toEqual({ raw: "1250,5" });
    expect(typeAmount("")).toEqual({ raw: "" });
  });

  it("refuses a third decimal, letters and more than 99 999,99", () => {
    expect(typeAmount("12,999")).toEqual({ reject: "format" });
    expect(typeAmount("12a")).toEqual({ reject: "format" });
    expect(typeAmount("100000")).toEqual({ reject: "max" });
  });

  it("reads a pasted amount in French or dot format", () => {
    expect(typeAmount("1.234,56")).toEqual({ raw: "1234,56" });
    expect(typeAmount("12,90 €")).toEqual({ raw: "12,90" });
  });

  it("a leading comma gives 0,", () => {
    expect(typeAmount(",5")).toEqual({ raw: "0,5" });
  });
});

describe("rawFromCents (an edit's stored amount)", () => {
  it("keeps both decimals when there are cents (126,40, not 126,4)", () => {
    expect(rawFromCents(12640)).toBe("126,40");
    expect(rawFromCents(1349)).toBe("13,49");
    expect(rawFromCents(5)).toBe("0,05");
    expect(rawFromCents(4300)).toBe("43");
  });
});

describe("displayAmount", () => {
  it("groups thousands while typing, as typed (no padding)", () => {
    expect(displayAmount("1250,5")).toBe(`1${NARROW_NBSP}250,5`);
    expect(displayAmount("12,")).toBe("12,");
    expect(displayAmount("")).toBe("");
  });
});

describe("readAddAmount (R28: the web parser's cap)", () => {
  it("reads cents", () => {
    expect(readAddAmount("12,9")).toEqual({ cents: 1290 });
    expect(readAddAmount("99999,99")).toEqual({ cents: MAX_ENTRY_CENTS });
  });

  it("explains what's wrong (09-content § Errors)", () => {
    expect(readAddAmount("")).toEqual({ error: "Indique un montant" });
    expect(readAddAmount("0,00")).toEqual({
      error: "Le montant doit être supérieur à 0",
    });
    expect(readAddAmount("100000")).toEqual({ error: "Montant trop élevé" });
    expect(readAddAmount("12,999")).toEqual({
      error: "Deux chiffres après la virgule au maximum",
    });
  });
});

describe("amountLabel (pocket-components § Amount entry, accessibility)", () => {
  it("says the amount, none, or the planned prefill", () => {
    expect(amountLabel("42,5", null)).toBe("Montant : 42 euros 50");
    expect(amountLabel("", null)).toBe("Montant : aucun");
    expect(amountLabel("", 6800)).toBe("Montant : 68 euros prévus");
  });
});

describe("Add must consume the whole amount", () => {
  it.each([
    "1.234,56,89",
    "1,234.56.78",
    "1.234,56,abc",
    "12 5",
    "1\t234",
    "1,2 3",
  ])("rejects %j without truncating or joining digits", (text) => {
    expect(typeAmount(text)).toEqual({ reject: "format" });
  });
  it("accepts a prefix euro and keeps typed precision", () => {
    expect(typeAmount("€1.234,50")).toEqual({ raw: "1234,50" });
  });
});
