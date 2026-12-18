import { describe, expect, it } from "vitest";
import { dayOrdinal, plural } from "./words";

describe("plural (RC15: French takes the singular for 0 and 1)", () => {
  it("0 and 1 are singular, 2 and more plural", () => {
    expect(plural(0, "compte")).toBe("compte");
    expect(plural(1, "compte")).toBe("compte");
    expect(plural(2, "compte")).toBe("comptes");
    expect(plural(31, "jour")).toBe("jours");
  });

  it("takes an irregular plural", () => {
    expect(plural(1, "non envoyée", "non envoyées")).toBe("non envoyée");
    expect(plural(2, "travail", "travaux")).toBe("travaux");
  });

  it("reads the size of a negative count", () => {
    expect(plural(-1, "jour")).toBe("jour");
    expect(plural(-3, "jour")).toBe("jours");
  });
});

describe("dayOrdinal (09-content: the first of the month is _1er_)", () => {
  it("writes 1 as 1er and every other day as its number", () => {
    expect(dayOrdinal(1)).toBe("1er");
    expect(dayOrdinal(2)).toBe("2");
    expect(dayOrdinal(31)).toBe("31");
  });
});
