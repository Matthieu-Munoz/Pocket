// _Tester un achat_ (docs/design/screens/home.md § Testing a purchase).
import { describe, expect, it } from "vitest";
import type { MonthKey } from "../domain/primitives";
import {
  type PurchaseInput,
  type PurchaseWhen,
  testPurchase,
} from "./purchase";
import { instalmentSchedule } from "./schedule";

const m = (s: string) => s as MonthKey;
const plain = (s: string) => s.replace(/[  ]/g, " ");
/** The example: 507,85 € left, then the margins À venir shows. */
const example: PurchaseInput = {
  month: m("2026-12"),
  forecast: 50785,
  coming: [
    { month: m("2027-01"), margin: 58235 },
    { month: m("2027-02"), margin: 59735 },
  ],
};
const test = (
  euros: number,
  when: PurchaseWhen,
  over: Partial<PurchaseInput> = {},
) => {
  const result = testPurchase(
    { ...example, ...over },
    { amount: Math.round(euros * 100), when },
  );
  return { ...result, verdict: plain(result.verdict) };
};

describe("home.md's sentences", () => {
  it.each([
    [100, "now", true, "Oui, ça passe."],
    [
      550,
      "now",
      false,
      "Pas ce mois-ci, il manquerait 42,15 €. En janvier, oui.",
    ],
    [
      600,
      "now",
      false,
      "Pas d’un coup, il manquerait 92,15 €. En 3 fois, oui.",
    ],
    [2000, "now", false, "Non, il manquerait 1 492,15 € en décembre."],
    [600, "three", true, "Oui, en 3 fois."],
    [2000, "three", false, "Non, il manquerait 158,82 € en décembre."],
    [550, "next", true, "Oui, en janvier."],
    [2000, "next", false, "Non, il manquerait 1 417,65 € en janvier."],
  ] as const)("%i € %s", (euros, when, ok, verdict) => {
    expect(test(euros, when)).toMatchObject({ ok, verdict });
  });
});

describe("what it judges", () => {
  it("only the months the purchase touches: a short December, January", () => {
    expect(test(100, "next", { forecast: -5215 })).toMatchObject({
      ok: true,
      verdict: "Oui, en janvier.",
    });
    expect(test(10, "now", { forecast: -5215 }).verdict).toBe(
      "Pas ce mois-ci, il manquerait 62,15 €. En janvier, oui.",
    );
  });

  it("exactly zero left is yes", () => {
    expect(test(507.85, "now")).toMatchObject({ ok: true });
    expect(test(507.86, "now").ok).toBe(false);
    expect(test(582.35, "next")).toMatchObject({ ok: true });
    expect(test(582.36, "next").ok).toBe(false);
  });

  it("when two months fail, the first is named", () => {
    const coming = [
      { month: m("2027-01"), margin: 1000 },
      { month: m("2027-02"), margin: 500 },
    ];
    expect(test(90, "three", { coming }).verdict).toBe(
      "Non, il manquerait 20 € en janvier.",
    );
  });

  it("the three payments are an instalment purchase's", () => {
    for (const amount of [10000, 10001, 200000, 33334, 5]) {
      const { months } = testPurchase(example, { amount, when: "three" });
      const [a, b, c] = instalmentSchedule(amount, 3) as [
        number,
        number,
        number,
      ];
      expect(months.map((x) => x.left)).toEqual([
        50785 - a,
        58235 - b,
        59735 - c,
      ]);
    }
  });

  it("a price of cents that can't be split is paid at once", () => {
    for (const amount of [1, 2, 4]) {
      const { months, ok } = testPurchase(example, { amount, when: "three" });
      expect(ok).toBe(true);
      expect(months[0]?.left).toBe(50785 - amount);
    }
  });

  it("shows the three months, whichever it touches", () => {
    expect(test(100, "next").months).toEqual([
      { label: "Décembre", left: 50785 },
      { label: "Janvier", left: 48235 },
      { label: "Février", left: 59735 },
    ]);
  });

  it("no price, no verdict", () => {
    for (const when of ["now", "three", "next"] as const) {
      expect(test(0, when)).toEqual({
        verdict: "",
        ok: false,
        months: [
          { label: "Décembre", left: 50785 },
          { label: "Janvier", left: 58235 },
          { label: "Février", left: 59735 },
        ],
      });
    }
  });
});
