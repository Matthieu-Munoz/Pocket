import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import {
  formatDayMonth,
  formatMoney,
  formatMonth,
  formatRange,
  hasTooManyDecimals,
  parseMoney,
  spokenMoney,
  spokenRange,
  weekDayName,
} from "./index";

// French typography (03-typography § Money): U+202F groups thousands, U+00A0
// sits before €, U+2212 is the minus.
const NNBSP = " ";
const NBSP = " ";
const MINUS = "−";

const d = (s: string) => s as IsoDate;
const m = (s: string) => s as MonthKey;

describe("formatMoney", () => {
  it("groups thousands with a narrow no-break space and puts a no-break space before €", () => {
    expect(formatMoney(123456)).toBe("1\u202F234,56\u00A0€");
    expect(formatMoney(123456)).toBe(`1${NNBSP}234,56${NBSP}€`);
  });

  it("drops ,00 by default (hideZero) and keeps it with centsMode: always", () => {
    expect(formatMoney(-1200)).toBe("\u221212\u00A0€");
    expect(formatMoney(-1200)).toBe(`${MINUS}12${NBSP}€`);
    expect(formatMoney(-1200, { centsMode: "always" })).toBe(
      "\u221212,00\u00A0€",
    );
    expect(formatMoney(3500, { centsMode: "always" })).toBe("35,00\u00A0€");
    expect(formatMoney(11667)).toBe("116,67\u00A0€");
  });

  it("hides only zero cents in hideZero mode, per value", () => {
    expect(formatMoney(3500, { centsMode: "hideZero" })).toBe("35\u00A0€");
    expect(formatMoney(11667, { centsMode: "hideZero" })).toBe("116,67\u00A0€");
    expect(formatMoney(0, { centsMode: "hideZero" })).toBe("0\u00A0€");
  });

  it("rounds to the euro with no € in euro mode", () => {
    expect(formatMoney(123456, { centsMode: "euro" })).toBe(`1${NNBSP}235`);
    expect(formatMoney(123449, { centsMode: "euro" })).toBe(`1${NNBSP}234`);
    expect(formatMoney(150, { centsMode: "euro" })).toBe("2");
    expect(formatMoney(-123456, { centsMode: "euro" })).toBe(
      `${MINUS}1${NNBSP}235`,
    );
    expect(formatMoney(150, { centsMode: "euro", sign: "ledger" })).toBe("+2");
    // Rounded to zero: never signed.
    expect(formatMoney(-40, { centsMode: "euro", sign: "ledger" })).toBe("0");
  });

  it("signs with the four sign modes, and never signs zero", () => {
    // negativeOnly (the default): − below zero only.
    expect(formatMoney(1800)).toBe("18\u00A0€");
    expect(formatMoney(-1800, { sign: "negativeOnly" })).toBe(
      "\u221218\u00A0€",
    );
    // ledger: − out, + in.
    expect(formatMoney(1800, { sign: "ledger" })).toBe("+18\u00A0€");
    expect(formatMoney(-1800, { sign: "ledger" })).toBe("\u221218\u00A0€");
    // spending: expenses (money out) unsigned, income and refunds with +.
    expect(formatMoney(-1800, { sign: "spending" })).toBe("18\u00A0€");
    expect(formatMoney(1800, { sign: "spending" })).toBe("+18\u00A0€");
    // none: never signed.
    expect(formatMoney(-1800, { sign: "none" })).toBe("18\u00A0€");
    expect(formatMoney(1800, { sign: "none" })).toBe("18\u00A0€");
    for (const sign of ["spending", "ledger", "negativeOnly", "none"] as const)
      expect(formatMoney(0, { sign })).toBe("0\u00A0€");
    expect(formatMoney(0, { centsMode: "always" })).toBe("0,00\u00A0€");
  });

  it("formats cents under one euro and large amounts", () => {
    expect(formatMoney(50)).toBe("0,50\u00A0€");
    expect(formatMoney(5)).toBe("0,05\u00A0€");
    expect(formatMoney(9_999_999_999)).toBe(
      `99${NNBSP}999${NNBSP}999,99${NBSP}€`,
    );
    expect(formatMoney(100_000)).toBe(`1${NNBSP}000${NBSP}€`);
    expect(formatMoney(99_900)).toBe(`999${NBSP}€`);
  });
});

describe("parseMoney", () => {
  it("accepts a comma or a dot, grouped thousands and plain integers", () => {
    expect(parseMoney("12,5")).toBe(1250);
    expect(parseMoney("12.50")).toBe(1250);
    expect(parseMoney("1\u202F234,56")).toBe(123456); // U+202F
    expect(parseMoney("1 234,56")).toBe(123456); // plain space
    expect(parseMoney("1 234,56")).toBe(123456);
    expect(parseMoney("1234")).toBe(123400);
    expect(parseMoney("  42  ")).toBe(4200);
    expect(parseMoney("0,05")).toBe(5);
    expect(parseMoney(",5")).toBe(50);
    expect(parseMoney("12,")).toBe(1200);
    expect(parseMoney("35 €")).toBe(3500);
  });

  it("reads a leading minus (hyphen or U+2212) as a negative amount", () => {
    expect(parseMoney("-12,40")).toBe(-1240);
    expect(parseMoney("−12,40")).toBe(-1240);
  });

  it("rejects empty, invalid and more than 2 decimals", () => {
    expect(parseMoney("12,345")).toBeNull();
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("   ")).toBeNull();
    expect(parseMoney("abc")).toBeNull();
    expect(parseMoney("12,5,0")).toBeNull();
    expect(parseMoney("1.234,567")).toBeNull();
    expect(parseMoney("12a")).toBeNull();
    expect(parseMoney(",")).toBeNull();
    expect(parseMoney("-")).toBeNull();
    // a space only groups thousands; anywhere else it is a typo, not ignored
    expect(parseMoney("1 2 3")).toBeNull();
    expect(parseMoney("12 5")).toBeNull();
    expect(parseMoney("12 50")).toBeNull();
    expect(parseMoney("1 234 567")).toBe(123456700);
    expect(parseMoney("12, 5")).toBeNull();
    expect(parseMoney("- 12")).toBeNull();
  });

  it("tells too many decimals apart from other invalid input", () => {
    expect(hasTooManyDecimals("12,345")).toBe(true);
    expect(hasTooManyDecimals("12.3456 €")).toBe(true);
    expect(hasTooManyDecimals("12,34")).toBe(false);
    expect(hasTooManyDecimals("abc")).toBe(false);
  });

  it("round-trips what formatMoney prints", () => {
    for (const cents of [0, 5, 50, 1250, 123456, -1240, 9_999_999_999]) {
      expect(parseMoney(formatMoney(cents))).toBe(cents);
      expect(parseMoney(formatMoney(cents, { centsMode: "always" }))).toBe(
        cents,
      );
    }
  });
});

// 10-accessibility § Money and pocket-components § Money: digits without a
// group separator, "euros" then the cents, "prévus" after planned amounts.
// (The plan's draft said "moins 1 234,56 €"; the docs win.)
describe("spokenMoney", () => {
  it("speaks euros and cents the way a person says them", () => {
    expect(spokenMoney(123456)).toBe("1234 euros 56");
    expect(spokenMoney(3500)).toBe("35 euros");
    expect(spokenMoney(50)).toBe("50 centimes");
    // Cents under 10 keep their zero, so 512,05 € is never heard as 512,50 € (month-close.md § Accessibility).
    expect(spokenMoney(51205)).toBe("512 euros 05");
    expect(spokenMoney(5)).toBe("5 centimes");
    expect(spokenMoney(1)).toBe("1 centime");
    expect(spokenMoney(100)).toBe("1 euro");
    expect(spokenMoney(150)).toBe("1 euro 50");
    expect(spokenMoney(0)).toBe("0 euro");
  });

  it("says moins and plus as the sign mode shows them", () => {
    expect(spokenMoney(-123456)).toBe("moins 1234 euros 56");
    expect(spokenMoney(-4800)).toBe("moins 48 euros");
    expect(spokenMoney(240000, { sign: "ledger" })).toBe("plus 2400 euros");
    expect(spokenMoney(-4800, { sign: "ledger" })).toBe("moins 48 euros");
    expect(spokenMoney(-4800, { sign: "spending" })).toBe("48 euros");
    expect(spokenMoney(240000, { sign: "spending" })).toBe("plus 2400 euros");
    expect(spokenMoney(-4800, { sign: "none" })).toBe("48 euros");
    expect(spokenMoney(0, { sign: "ledger" })).toBe("0 euro");
  });

  it("says the rounded euros in euro mode", () => {
    expect(spokenMoney(123456, { centsMode: "euro" })).toBe("1235 euros");
    expect(spokenMoney(-40, { centsMode: "euro" })).toBe("0 euro");
    expect(spokenMoney(11667, { centsMode: "euro", planned: true })).toBe(
      "117 euros prévus",
    );
  });

  it("adds prévus after a planned amount", () => {
    expect(spokenMoney(3500, { planned: true })).toBe("35 euros prévus");
    expect(spokenMoney(100, { planned: true })).toBe("1 euro prévu");
    expect(spokenMoney(11667, { planned: true })).toBe("116 euros 67 prévus");
  });
});

describe("dates", () => {
  it("names budget months in lowercase, long and short", () => {
    expect(formatMonth(m("2026-12"), "long")).toBe("décembre 2026");
    expect(formatMonth(m("2026-12"), "short")).toBe("déc. 2026");
    expect(formatMonth(m("2027-01"), "short")).toBe("janv. 2027");
    expect(formatMonth(m("2027-05"), "short")).toBe("mai 2027");
    expect(formatMonth(m("2027-06"), "short")).toBe("juin 2027");
    expect(formatMonth(m("2027-07"), "short")).toBe("juil. 2027");
    expect(formatMonth(m("2027-08"), "long")).toBe("août 2027");
    expect(formatMonth(m("2027-02"), "short")).toBe("févr. 2027");
  });

  it("formats a compact day and a budget month range", () => {
    expect(formatDayMonth(d("2026-12-05"))).toBe("5 déc.");
    expect(formatDayMonth(d("2027-01-04"))).toBe("4 janv.");
    expect(formatDayMonth(d("2027-03-15"))).toBe("15 mars");
    expect(formatRange({ start: d("2026-12-05"), end: d("2027-01-04") })).toBe(
      "5 déc. → 4 janv.",
    );
    expect(formatRange({ start: d("2027-07-05"), end: d("2027-08-04") })).toBe(
      "5 juil. → 4 août",
    );
  });

  it("writes day 1 as 1er (R23, 03-typography § Dates)", () => {
    expect(formatDayMonth(d("2026-12-01"))).toBe("1er déc.");
    expect(formatRange({ start: d("2027-01-01"), end: d("2027-01-31") })).toBe(
      "1er janv. → 31 janv.",
    );
  });

  it("names an ISO weekday in lowercase, lundi … dimanche (owner round)", () => {
    expect(weekDayName(3)).toBe("mercredi");
    expect([1, 2, 3, 4, 5, 6, 7].map(weekDayName)).toEqual([
      "lundi",
      "mardi",
      "mercredi",
      "jeudi",
      "vendredi",
      "samedi",
      "dimanche",
    ]);
    expect(() => weekDayName(0)).toThrow(RangeError);
    expect(() => weekDayName(8)).toThrow(RangeError);
  });

  it("speaks a range in full words (09-content glossary: budget month)", () => {
    expect(spokenRange({ start: d("2026-12-05"), end: d("2027-01-04") })).toBe(
      "du 5 décembre au 4 janvier",
    );
    expect(spokenRange({ start: d("2026-12-01"), end: d("2026-12-31") })).toBe(
      "du 1er décembre au 31 décembre",
    );
  });
});

describe("a single pasted money value (patterns · Parsing French numbers)", () => {
  it.each(["1.234,56", "1,234.56", "€1 234,56", "€ 1 234,56", "1 234.56 €"])(
    "reads %s exactly",
    (input) => {
      expect(parseMoney(input)).toBe(123456);
    },
  );
  it.each([
    "1\t234",
    "1\n234",
    "1\r234",
    "1.23,56",
    "1,234.56.7",
    "1.234,56,89",
    "€12€",
    "12 50",
  ])("rejects malformed or multi-cell %j", (input) => {
    expect(parseMoney(input)).toBeNull();
  });
});
