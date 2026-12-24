import { NARROW_NBSP, NBSP } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  amountLabel,
  displayAmount,
  MAX_ENTRY_CENTS,
  pressKey,
  rawCents,
  rawFromCents,
  readAddAmount,
  readTyping,
  settledAmount,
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
    "1\t234",
    "1,2 3",
    "15-2,5",
    "-5",
  ])("rejects %j without truncating or joining digits", (text) => {
    expect(typeAmount(text)).toEqual({ reject: "format" });
  });
  it("accepts a prefix euro and keeps typed precision", () => {
    expect(typeAmount("€1.234,50")).toEqual({ raw: "1234,50" });
  });
});

describe("a sum (LG-02), held as typed", () => {
  it("keeps a text more keys can finish, and refuses what can't be read", () => {
    for (const text of ["12+", "12+3,50", "12+3,", "1.234", "12 5"])
      expect(typeAmount(text)).toEqual({ raw: text });
    for (const text of ["12++", "12+-3", "12+a", "+", "12*2"])
      expect(typeAmount(text)).toEqual({ reject: "format" });
  });

  it("caps the total as it caps an amount", () => {
    expect(typeAmount("99999+0,99")).toEqual({ raw: "99999+0,99" });
    expect(typeAmount("99999+1")).toEqual({ reject: "max" });
  });

  it("reads its total, and nothing from one left unfinished", () => {
    expect(rawCents("12+3,50")).toBe(1550);
    expect(rawCents("12+")).toBeNull();
    expect(readAddAmount("12+3,50")).toEqual({ cents: 1550 });
    expect(readAddAmount("12+")).toEqual({ error: "Indique un montant" });
    expect(readAddAmount("1.234")).toEqual({
      error: "Deux chiffres après la virgule au maximum",
    });
  });

  it("shows as typed, with no grouping of its own", () => {
    expect(displayAmount("1234+5")).toBe("1234+5");
    expect(amountLabel("12+3,50", null)).toBe(`Montant${NBSP}: 15 euros 50`);
    expect(amountLabel("12+", 6800)).toBe(`Montant${NBSP}: aucun`);
  });

  it("becomes its total once left; anything else stays", () => {
    expect(settledAmount("12+3,50")).toBe("15,50");
    expect(settledAmount("12+3,")).toBe("15");
    expect(settledAmount("12+")).toBe("12+");
    expect(settledAmount("1.234")).toBe("1.234");
    expect(settledAmount("12,5")).toBe("12,5");
  });

  it("the keypad types in the last term", () => {
    expect(pressKey("12,50+3", ",")).toEqual({ raw: "12,50+3," });
    expect(pressKey("12,50+3,5", "00")).toEqual({ raw: "12,50+3,50" });
    expect(pressKey("12,50+3,50", "1")).toEqual({ reject: "format" });
    expect(pressKey("12+", "4")).toEqual({ raw: "12+4" });
    expect(pressKey("12+", "back")).toEqual({ raw: "12" });
    expect(pressKey("12+3", "clear")).toEqual({ raw: "" });
    expect(pressKey("99999+", "2")).toEqual({ reject: "max" });
    expect(pressKey("1.234", ",")).toEqual({ raw: "1234," });
  });
});

describe("readTyping, a field read after each edit", () => {
  const key = (data: string) => ({ inputType: "insertText", data });
  /** Types `text` as the browser does, from the field's own display. */
  const type = (text: string, start = "") => {
    let typed = { raw: start, dot: false };
    for (const data of text) {
      const step = readTyping(`${displayAmount(typed.raw)}${data}`, key(data), {
        ...typed,
      });
      if ("reject" in step) return { refused: step.text, reject: step.reject };
      typed = step;
    }
    return typed.raw;
  };

  it.each([
    ["12+3,50", "12+3,50"],
    ["1.234,56", "1234,56"],
    ["1.234", "1.234"],
    ["1.23", "1,23"],
    ["1234+5", "1234+5"],
    ["12 500", "12500"],
    ["12 5", "12 5"],
    ["12 + 3", "12 + 3"],
  ])("%s typed", (text, raw) => {
    expect(type(text)).toBe(raw);
  });

  it("the sixth digit is over the maximum", () => {
    expect(type("1234567")).toEqual({
      refused: "123456",
      reject: "max",
    });
  });

  it.each([
    ["15-2,5", "15-"],
    ["12x34", "12x"],
    ["12,3456", "12,345"],
    ["1,234.56", "1,234"],
  ])("%s stops at %s, kept whole", (text, refused) => {
    expect(type(text)).toEqual({ refused, reject: "format" });
  });

  it("a paste must be an amount: what a key could finish isn't one", () => {
    const paste = { inputType: "insertFromPaste", data: null };
    const from = { raw: "42", dot: false };
    expect(readTyping("12+3,50", paste, from)).toMatchObject({
      raw: "12+3,50",
      whole: true,
    });
    for (const text of ["1.234", "12 5", "12+", "bonjour"])
      expect(readTyping(text, paste, from)).toMatchObject({
        reject: "format",
        whole: true,
      });
  });

  it("deleting back to a dot typed keeps it a dot", () => {
    const back = { inputType: "deleteContentBackward", data: null };
    const step = readTyping("1.23", back, { raw: "1.234", dot: false });
    expect(step).toMatchObject({ raw: "1,23", dot: true });
  });
});
