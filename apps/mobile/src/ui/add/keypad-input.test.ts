import { describe, expect, it } from "vitest";
import {
  amountLabel,
  CATCHER,
  caught,
  type KeypadKey,
  keypadCents,
  MAX_HELPER_MS,
  MAX_TRANSACTION_CENTS,
  maxHelperOnce,
  pressKey,
  readPaste,
  typedAmountText,
} from "./keypad-input";

/** Types keys from empty, failing the test if one is refused. */
function typed(...keys: KeypadKey[]): string {
  return keys.reduce((text, key) => {
    const r = pressKey(text, key);
    expect(r.outcome, `${text} + ${key}`).toBe("ok");
    return r.text;
  }, "");
}

describe("pressKey (pocket-components § Keypad, Input rules)", () => {
  it("builds 1, 12, 12, 12,4, 12,40 left to right", () => {
    expect(typed("1")).toBe("1");
    expect(typed("1", "2")).toBe("12");
    expect(typed("1", "2", ",")).toBe("12,");
    expect(typed("1", "2", ",", "4")).toBe("12,4");
    expect(typed("1", "2", ",", "4", "0")).toBe("12,40");
  });

  it("refuses a third decimal and a second comma", () => {
    expect(pressKey("12,40", "5")).toEqual({
      text: "12,40",
      outcome: "reject",
    });
    expect(pressKey("12,4", ",")).toEqual({ text: "12,4", outcome: "reject" });
    expect(pressKey("12,", ",")).toEqual({ text: "12,", outcome: "reject" });
  });

  it("refuses 0 and 00 as the first key", () => {
    expect(pressKey("", "0")).toEqual({ text: "", outcome: "reject" });
    expect(pressKey("", "00")).toEqual({ text: "", outcome: "reject" });
  });

  it("a comma first gives 0,", () => {
    expect(pressKey("", ",")).toEqual({ text: "0,", outcome: "ok" });
    expect(typed(",", "5")).toBe("0,5");
  });

  it("0 then a digit replaces the 0", () => {
    // `0` alone comes from erasing `0,`.
    const zero = pressKey("0,", "back").text;
    expect(zero).toBe("0");
    expect(pressKey(zero, "7")).toEqual({ text: "7", outcome: "ok" });
    expect(pressKey(zero, "0").outcome).toBe("reject");
    expect(pressKey(zero, "00").outcome).toBe("reject");
  });

  it("00 fills as many zeros as fit", () => {
    expect(pressKey("12", "00")).toEqual({ text: "1200", outcome: "ok" });
    expect(pressKey("1234", "00")).toEqual({ text: "12340", outcome: "ok" });
    expect(pressKey("12,", "00")).toEqual({ text: "12,00", outcome: "ok" });
    expect(pressKey("12,5", "00")).toEqual({ text: "12,50", outcome: "ok" });
    expect(pressKey("12,50", "00").outcome).toBe("reject");
  });

  it("backspace removes the last character, a trailing comma too", () => {
    expect(pressKey("12,4", "back").text).toBe("12,");
    expect(pressKey("12,", "back").text).toBe("12");
    expect(pressKey("1", "back").text).toBe("");
    expect(pressKey("", "back")).toEqual({ text: "", outcome: "reject" });
  });

  it("long-press backspace clears", () => {
    expect(pressKey("12 345,6".replace(" ", ""), "clear")).toEqual({
      text: "",
      outcome: "ok",
    });
  });

  it("caps at 99 999,99 € (R28): a sixth digit before the comma is the max", () => {
    expect(MAX_TRANSACTION_CENTS).toBe(9_999_999);
    expect(typed("9", "9", "9", "9", "9", ",", "9", "9")).toBe("99999,99");
    expect(keypadCents("99999,99")).toBe(9_999_999);
    expect(pressKey("99999", "1")).toEqual({ text: "99999", outcome: "max" });
    expect(pressKey("12345", "00")).toEqual({ text: "12345", outcome: "max" });
    // Decimals still fit after five digits.
    expect(pressKey("12345", ",").outcome).toBe("ok");
  });
});

describe("keypadCents", () => {
  it("reads integer cents", () => {
    expect(keypadCents("")).toBeNull();
    expect(keypadCents("12")).toBe(1200);
    expect(keypadCents("12,")).toBe(1200);
    expect(keypadCents("12,4")).toBe(1240);
    expect(keypadCents("12,40")).toBe(1240);
    expect(keypadCents("0,05")).toBe(5);
    expect(keypadCents("0,")).toBe(0);
  });
});

describe("typedAmountText (pocket-components § Amount entry)", () => {
  it("formats as typed, with French grouping, no invented zeros", () => {
    expect(typedAmountText("1250,5")).toBe("1\u202f250,5\u00a0€");
    expect(typedAmountText("12,")).toBe("12,\u00a0€");
    expect(typedAmountText("42,50")).toBe("42,50\u00a0€");
    expect(typedAmountText("99999")).toBe("99\u202f999\u00a0€");
  });
});

describe("amountLabel (spoken)", () => {
  it("says the amount, none, or the planned prefill", () => {
    expect(amountLabel({ text: "42,50", prefill: null })).toBe(
      "Montant\u00a0: 42 euros 50",
    );
    expect(amountLabel({ text: "", prefill: null })).toBe(
      "Montant\u00a0: aucun",
    );
    expect(amountLabel({ text: "", prefill: 6800 })).toBe(
      "Montant\u00a0: 68 euros prévus",
    );
  });
});

describe("maxHelperOnce", () => {
  it("shows the max helper once per session, for 3 s", () => {
    expect(MAX_HELPER_MS).toBe(3000);
    const session = { shown: false };
    expect(maxHelperOnce(session)).toBe(true);
    expect(maxHelperOnce(session)).toBe(false);
  });
});

describe("a sum pasted (LG-02), held as it reads", () => {
  it("is worth its total, and shows as typed", () => {
    expect(keypadCents("12+3,50")).toBe(1550);
    expect(keypadCents("12+")).toBeNull();
    expect(typedAmountText("12+3,50")).toBe("12+3,50\u00a0€");
    expect(amountLabel({ text: "12+3,50", prefill: null })).toBe(
      "Montant\u00a0: 15 euros 50",
    );
    expect(amountLabel({ text: "12+", prefill: 6800 })).toBe(
      "Montant\u00a0: aucun",
    );
  });

  it("takes the keys in its last term, up to the maximum", () => {
    const key = (text: string, k: Parameters<typeof pressKey>[1]) =>
      pressKey(text, k);
    expect(key("12,50+3", ",")).toEqual({ text: "12,50+3,", outcome: "ok" });
    expect(key("12,50+3,5", "00").text).toBe("12,50+3,50");
    expect(key("12+3,50", "1").outcome).toBe("reject");
    expect(key("12+3", "back").text).toBe("12+");
    expect(key("12+", "back").text).toBe("12");
    expect(key("12+3", "clear").text).toBe("");
    expect(key("99999+", "2")).toEqual({ text: "99999+", outcome: "max" });
  });
});

describe("readPaste", () => {
  it.each([
    ["42,50", "42,50"],
    [" 1\u202f234,56 € ", "1234,56"],
    ["1.234,56", "1234,56"],
    ["12+3,50", "12+3,50"],
    ["12 € + 3,50 €", "12+3,50"],
    ["1 234 + 5", "1234+5"],
  ])("%j is read %s", (copied, text) => {
    expect(readPaste(copied)).toEqual({ text });
  });

  it.each([
    ["bonjour", "Indique un montant"],
    ["", "Indique un montant"],
    ["12+", "Indique un montant"],
    ["12\n+3", "Indique un montant"],
    ["1.234", "Deux chiffres après la virgule au maximum"],
    ["0", "Le montant doit être supérieur à 0"],
    ["-5", "Le montant doit être supérieur à 0"],
    ["99999+1", "Montant trop élevé"],
  ])("%j is refused: %s", (copied, error) => {
    expect(readPaste(copied)).toEqual({ error });
  });
});

describe("caught: a keyboard's keys and the menu's paste", () => {
  const rest = { text: CATCHER, at: 0 };
  it("a key is the keypad's own, wherever the caret stood", () => {
    expect(caught(`${CATCHER}5`, rest, 1000)).toEqual({ keys: ["5"] });
    expect(caught(`5${CATCHER}`, rest, 1000)).toEqual({ keys: ["5"] });
    for (const comma of [",", "."])
      expect(caught(CATCHER + comma, rest, 1000)).toEqual({ keys: [","] });
    expect(caught("", rest, 1000)).toEqual({ keys: ["back"] });
  });

  it("another key is no key of the amount", () => {
    for (const key of ["+", "a", "-", " "])
      expect(caught(CATCHER + key, rest, 1000)).toEqual({ keys: [null] });
  });

  it("more than one character is a paste, read whole", () => {
    expect(caught(`${CATCHER}12+3,50`, rest, 1000)).toEqual({
      pasted: "12+3,50",
    });
    // Over the hidden character, once all is selected.
    expect(caught("42", rest, 1000)).toEqual({ pasted: "42" });
  });

  it("two keys before the field was emptied are two keys", () => {
    const last = { text: `${CATCHER}5`, at: 1000 };
    expect(caught(`${CATCHER}56`, last, 1040)).toEqual({ keys: ["6"] });
    expect(caught(CATCHER, last, 1040)).toEqual({ keys: ["back"] });
    expect(caught(`${CATCHER}56`, last, 3000)).toEqual({ pasted: "56" });
    // Emptied in between: the same key twice, or a digit after a backspace.
    expect(caught(`${CATCHER}5`, last, 1040)).toEqual({ keys: ["5"] });
    const back = { text: "", at: 1000 };
    expect(caught(`${CATCHER}5`, back, 1040)).toEqual({ keys: ["5"] });
    expect(caught("5", back, 1040)).toEqual({ keys: ["5"] });
  });
});
