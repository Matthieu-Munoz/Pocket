// The sheet of _Tester un achat_: its choices, its verdict and its months.
import { describe, expect, it } from "vitest";
import type { MonthKey } from "../../domain/primitives";
import type { PurchaseInput } from "../../engine/purchase";
import { purchaseView } from "./purchase";

const m = (s: string) => s as MonthKey;
const plain = (s: string) => s.replace(/[  ]/g, " ");
const example: PurchaseInput = {
  month: m("2026-12"),
  forecast: 50000,
  coming: [
    { month: m("2027-01"), margin: 100000 },
    { month: m("2027-02"), margin: 25000 },
  ],
};

describe("purchaseView", () => {
  it("asks for a price first, the choices ready, nothing to press", () => {
    const view = purchaseView(example, { amount: 0, when: "now" });
    expect(plain(view.verdict)).toBe("Combien coûte-t-il ?");
    expect(view.ready).toBe(false);
    expect(view.choices).toEqual([
      { when: "now", label: "Maintenant", selected: true },
      { when: "three", label: "En 3 fois", selected: false },
      { when: "next", label: "En janvier", selected: false },
    ]);
  });

  it("each month's bar: what it had, and what stays of it", () => {
    const view = purchaseView(example, { amount: 30000, when: "now" });
    expect(view).toMatchObject({ ready: true, ok: true });
    expect(
      view.months.map((x) => [
        x.label,
        plain(x.left),
        x.width,
        x.level,
        x.short,
      ]),
    ).toEqual([
      ["Décembre", "200 €", 0.5, 0.4, false],
      ["Janvier", "1 000 €", 1, 1, false],
      ["Février", "250 €", 0.25, 1, false],
    ]);
    expect(view.months[0]?.spoken).toBe("Décembre, 200 euros prévus");
  });

  it("a month it breaks is hatched, with its minus", () => {
    const view = purchaseView(example, { amount: 60000, when: "now" });
    expect(view.months[0]).toMatchObject({ level: 0, short: true });
    expect(plain(view.months[0]?.left ?? "")).toBe("−100 €");
  });

  it("_C’est déjà acheté_ only for now", () => {
    const bought = (when: "now" | "three" | "next") =>
      purchaseView(example, { amount: 100, when }).canBeBought;
    expect([bought("now"), bought("three"), bought("next")]).toEqual([
      true,
      false,
      false,
    ]);
  });
});
