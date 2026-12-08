import { NARROW_NBSP, NBSP } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { heroParts, splitTitle } from "./highlight";

describe("splitTitle", () => {
  it("marks the first word of a title", () => {
    expect(splitTitle("Plan")).toEqual(["Plan", ""]);
    expect(splitTitle("Mes comptes")).toEqual(["Mes", " comptes"]);
    expect(splitTitle("Reste à dépenser")).toEqual(["Reste", " à dépenser"]);
  });

  it("never swipes a lone letter: a short first word takes the next one along", () => {
    expect(splitTitle("À venir")).toEqual(["À venir", ""]);
  });
});

describe("heroParts", () => {
  it("splits the hero amount into euros and the smaller cents with €", () => {
    expect(heroParts(78565)).toEqual({ euros: "785", rest: `,65${NBSP}€` });
  });

  it("keeps the cents when they are zero (a real amount) and groups thousands", () => {
    expect(heroParts(123400)).toEqual({
      euros: `1${NARROW_NBSP}234`,
      rest: `,00${NBSP}€`,
    });
  });

  it("keeps the minus sign with the euros", () => {
    expect(heroParts(-1240).euros).toBe("−12");
  });
});
