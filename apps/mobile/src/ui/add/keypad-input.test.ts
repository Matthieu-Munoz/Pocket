import { describe, expect, it } from "vitest";
import {
  amountLabel,
  type KeypadKey,
  keypadCents,
  MAX_HELPER_MS,
  MAX_TRANSACTION_CENTS,
  maxHelperOnce,
  pressKey,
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
