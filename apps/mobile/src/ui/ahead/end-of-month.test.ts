// _À la fin du mois : 6 833,36 € de côté, 3 447 € à rembourser._ as TalkBack
// says it (D9): the shared sentence, its amounts in words from the cents.
import { describe, expect, it } from "vitest";
import { endOfMonthSpoken } from "./end-of-month";

describe("the end-of-month sentence, spoken", () => {
  it("reads both amounts in words", () => {
    expect(endOfMonthSpoken({ aside: 683336, debt: 344700, loans: [] })).toBe(
      "À la fin du mois : 6833 euros 36 de côté, 3447 euros à rembourser.",
    );
  });

  it("reads one amount, and nothing without either", () => {
    expect(endOfMonthSpoken({ aside: 0, debt: 120000, loans: [] })).toBe(
      "À la fin du mois : 1200 euros à rembourser.",
    );
    expect(endOfMonthSpoken({ aside: 0, debt: 0, loans: [] })).toBeNull();
  });
});
