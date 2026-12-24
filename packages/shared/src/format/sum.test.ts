import { describe, expect, it } from "vitest";
import { MINUS, NARROW_NBSP, NBSP, parseMoney } from "./money";
import { readSum, sumAmounts, sumTotal } from "./sum";

/** What a field typed key by key holds after each key. */
const keys = (text: string) =>
  [...text].map((_, i) => readSum(text.slice(0, i + 1)).state);

describe("sumAmounts", () => {
  it.each([
    ["12+3,50", 1550],
    ["12 + 3,50", 1550],
    ["1200+45,30", 124530],
    ["12.5+3,50", 1600],
    ["1.234,56", 123456],
    ["1.234,56+10", 124456],
    [`1${NARROW_NBSP}234,56 + 1${NBSP}000`, 223456],
    ["12 €+3,50 €", 1550],
    ["€ 12+3", 1500],
    ["0,10+0,20", 30],
    ["1+2+3", 600],
    ["12+3,", 1500],
  ])("%s is %i cents", (text, cents) => {
    expect(sumAmounts(text)).toBe(cents);
  });

  it.each([
    "12 5",
    "15-2,5",
    `15${MINUS}2,5`,
    "-5+10",
    "10+-5",
    "12+",
    "+12",
    "12++3",
    "12+3 5",
    "1 2+3",
    "1.234",
    "1,234",
    "1.23+4,567",
    "12*2",
    "12/2",
    "(12+3)",
    "=12+3",
    "12+abc",
    "12\n+3",
    "12\t+3",
    "12+3\r\n4",
    "",
    " ",
    "+",
  ])("%j is refused, never misread", (text) => {
    expect(sumAmounts(text)).toBeNull();
  });

  it("reads one amount as the French parser does", () => {
    for (const text of ["12", "12,5", "12,", "-12,50", "€ 12", "1 234,56"])
      expect(sumAmounts(text)).toBe(parseMoney(text));
  });

  it("refuses a total no integer can hold exactly", () => {
    const most = "90071992547409,91";
    expect(sumAmounts(most)).toBe(Number.MAX_SAFE_INTEGER);
    expect(sumAmounts(`${most}+0,01`)).toBeNull();
  });
});

describe("readSum, key by key", () => {
  it("never refuses a key on the way to 12+3,50, and never reads 123,50", () => {
    expect(keys("12+3,50")).toEqual([
      "complete",
      "complete",
      "unfinished",
      "complete",
      "unfinished",
      "complete",
      "complete",
    ]);
    expect(readSum("12+")).toEqual({ state: "unfinished", cents: null });
    expect(readSum("12+3,")).toEqual({ state: "unfinished", cents: 1500 });
    expect(readSum("12+3,50")).toEqual({ state: "complete", cents: 1550 });
  });

  it("holds 1.234,56 to its end, with nothing to save at 1.234", () => {
    expect(keys("1.234,56")).not.toContain("refused");
    expect(readSum("1.234")).toEqual({ state: "unfinished", cents: null });
    expect(keys("12+1.234,56")).not.toContain("refused");
    expect(keys("1.234.567,8")).not.toContain("refused");
  });

  it("holds 12 500 while its group is typed: 12 5 has no amount yet", () => {
    expect(keys("12 500")).not.toContain("refused");
    expect(readSum("12 5")).toEqual({ state: "unfinished", cents: null });
    expect(readSum("12 500")).toEqual({ state: "complete", cents: 1250000 });
  });

  it.each(["", ",", "12+,", "-", "€", "12 + "])("%j can go on", (text) => {
    expect(readSum(text)).toEqual({ state: "unfinished", cents: null });
  });

  it.each([
    "15-",
    "15-2",
    "12+-",
    "+",
    "12++",
    "1 2+",
    "1.234+",
    "12,345",
    "1234.567",
    "12+3,505",
    "12 5 €",
    "1234 5",
    "12a",
  ])("%j can't become a sum", (text) => {
    expect(readSum(text)).toEqual({ state: "refused", cents: null });
  });

  it("always holds what sumAmounts answers", () => {
    for (const text of ["12", "12+", "12+3,", "12 5", "1.234", "x", "-3", ""])
      expect(readSum(text).cents).toBe(sumAmounts(text));
  });
});

describe("sumTotal, the line under a field", () => {
  /** The total shown after each key. */
  const totals = (text: string) => {
    let last: number | null = null;
    return [...text].map((_, i) => {
      last = sumTotal(text.slice(0, i + 1), last);
      return last;
    });
  };

  it("shows once there is something to add, and stays while a term is typed", () => {
    expect(totals("12+3,50")).toEqual([
      null,
      null,
      null,
      1500,
      1500,
      1550,
      1550,
    ]);
    expect(totals("12+3+4")).toEqual([null, null, null, 1500, 1500, 1900]);
  });

  it("goes with the last +, and with a sum that can't be read", () => {
    expect(sumTotal("12", 1500)).toBeNull();
    expect(sumTotal("12+", 1500)).toBe(1500);
    expect(sumTotal("12+3x", 1500)).toBeNull();
    expect(sumTotal("1.234", 1500)).toBeNull();
    expect(sumTotal("", 1500)).toBeNull();
  });
});
