import { describe, expect, it } from "vitest";
import { spokenAmount, spokenSentence } from "./spoken";

// The table in pocket-components § Money, Screen reader.
describe("spokenAmount", () => {
  it("reads digits without group separators, then the cents", () => {
    expect(spokenAmount(123456, "real")).toBe("1234 euros 56");
  });

  it("does not speak zero cents", () => {
    expect(spokenAmount(3500, "real")).toBe("35 euros");
  });

  it("adds prévus after a planned amount", () => {
    expect(spokenAmount(3500, "planned")).toBe("35 euros prévus");
  });

  it("speaks centimes alone below one euro", () => {
    expect(spokenAmount(50, "real")).toBe("50 centimes");
  });

  it("uses the singular for one euro", () => {
    expect(spokenAmount(100, "real")).toBe("1 euro");
  });

  it("agrees prévu with a single euro or centime", () => {
    expect(spokenAmount(100, "planned")).toBe("1 euro prévu");
    expect(spokenAmount(1, "planned")).toBe("1 centime prévu");
    expect(spokenAmount(150, "planned")).toBe("1 euro 50 prévus");
  });

  it("says moins and plus as the sign mode shows them", () => {
    expect(spokenAmount(-4800, "real")).toBe("moins 48 euros");
    expect(spokenAmount(240000, "real", { sign: "ledger" })).toBe(
      "plus 2400 euros",
    );
    expect(spokenAmount(-4800, "real", { sign: "spending" })).toBe("48 euros");
    expect(spokenAmount(-15500, "planned", { sign: "none" })).toBe(
      "155 euros prévus",
    );
  });

  it("says the rounded euros in euro mode, as shown", () => {
    expect(spokenAmount(123456, "real", { centsMode: "euro" })).toBe(
      "1235 euros",
    );
  });
});

// D9: a shared sentence that only comes as shown text (_il reste 90,70 €_,
// _383,75 € par an_, _−35 €_) is read with each of its amounts in words, the
// cents of the exact amount the formatter printed, its sign kept.
describe("spokenSentence", () => {
  it("reads every amount of a sentence in words", () => {
    expect(spokenSentence("il reste 90,70 €")).toBe("il reste 90 euros 70");
    expect(spokenSentence("1 383,75 € par an, 1,2 % de tes revenus")).toBe(
      "1383 euros 75 par an, 1,2 % de tes revenus",
    );
    expect(spokenSentence("3 € de trop")).toBe("3 euros de trop");
  });

  it("keeps the amount's sign and its planned agreement", () => {
    expect(spokenSentence("+2 580 €", { planned: true })).toBe(
      "plus 2580 euros prévus",
    );
    expect(spokenSentence("−35 €", { planned: true })).toBe(
      "moins 35 euros prévus",
    );
    expect(spokenSentence("1 €", { planned: true })).toBe("1 euro prévu");
  });

  it("leaves a sentence without an amount as it is", () => {
    expect(spokenSentence("12 opérations")).toBe("12 opérations");
  });
});
