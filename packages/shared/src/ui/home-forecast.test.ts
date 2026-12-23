// The pace under _Reste à dépenser_ and _D’où vient ton reste_ (Home
// redesign, F1 and F2; pocket-objects § Pace row, home.md § D’où vient ton
// reste, 09-content § Home).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { anyBudget } from "../engine/budgets.testkit";
import { openingOf } from "../engine/first-month";
import { exampleInput, row, startOn } from "../engine/first-month.testkit";
import { leftToSpend } from "../engine/month";
import { planFor, planSummary } from "../engine/schedule";
import type { MonthInput } from "../engine/types";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { monthInputFor } from "../views/month-input";
import { planBundle } from "../views/plan";
import { TestStore } from "../views/testing";
import { breakdownView, PACE_COPY, paceView, restOpens } from "./home-forecast";

const plain = (s: string | null | undefined) =>
  s?.replace(/[\u00a0\u202f]/g, " ");
const figures = (
  forecast: number,
  daysLeft = 26,
  daysLeftInWeek = 4,
): Parameters<typeof paceView>[0] => ({
  forecast,
  daysLeft,
  daysLeftInWeek,
  perDay: Math.floor(Math.max(0, forecast) / daysLeft),
  leftThisWeek: Math.floor((Math.max(0, forecast) * daysLeftInWeek) / daysLeft),
});

describe("paceView", () => {
  it("the example: 19,53 € a day, 78,13 € until Sunday, and what each pace leaves", () => {
    const v = paceView(figures(50785));
    expect(plain(v?.day)).toBe("19,53 €");
    expect(plain(v?.week)).toBe("78,13 €");
    expect(v?.dayLabel).toBe("Par jour, pendant 26 jours");
    expect(v?.weekLabel).toBe("Jusqu’à dimanche, 4 jours");
    expect(v?.spoken).toBe(
      "19 euros 53 par jour, 78 euros 13 jusqu’à dimanche. Voir ton rythme.",
    );
    // Half of 19,53 to the nearest 5 €: 10 €, so 507,85 − 260 = 247,85 €.
    expect(
      v?.rows.map((r) => [plain(r.label), plain(r.text), r.left, r.rate]),
    ).toEqual([
      ["à 0 €", "507,85 €", 50785, 0],
      ["à 10 €", "247,85 €", 24785, 1000],
      ["à 19,53 €", "0 €", 0, 1953],
    ]);
    expect(v?.rows.map((r) => r.level)).toEqual([1, 24785 / 50785, 0]);
  });

  it("under 10 € a day, half is down to the cent", () => {
    // 100 € over 26 days: 3,84 € a day, half 1,92 €.
    expect(paceView(figures(10000))?.rows.map((r) => r.rate)).toEqual([
      0, 192, 384,
    ]);
    // Exactly 10 € a day: half is 5 €.
    expect(paceView(figures(26000))?.rows.map((r) => r.rate)).toEqual([
      0, 500, 1000,
    ]);
  });

  it("no pace at zero, below, and on the month's last day or after it", () => {
    expect(paceView(figures(0))).toBeNull();
    expect(paceView(figures(-5215))).toBeNull();
    expect(paceView(figures(50785, 1, 1))).toBeNull();
    expect(paceView({ ...figures(50785), daysLeft: 0 })).toBeNull();
  });

  it("no week on a Sunday, nor when the month ends by Sunday", () => {
    const sunday = paceView(figures(50785, 23, 1));
    expect(sunday).toMatchObject({ week: null, weekLabel: null });
    expect(plain(sunday?.day)).toBe("22,08 €");
    expect(sunday?.spoken).toBe("22 euros 08 par jour. Voir ton rythme.");
    expect(paceView(figures(50785, 3, 3))?.week).toBeNull();
    // The month ends on Monday: Sunday still comes before it.
    expect(plain(paceView(figures(50785, 5, 4))?.week)).toBe("406,28 €");
    // A future month whose first week hasn't started.
    expect(paceView(figures(58235, 31, 0))?.week).toBeNull();
  });

  it("0,10 €: 0,00 € a day, and no pace listed twice", () => {
    const v = paceView(figures(10));
    expect(plain(v?.day)).toBe("0,00 €");
    expect(v?.rows.map((r) => [r.rate, r.left])).toEqual([[0, 10]]);
  });

  it("the sheet's fixed words", () => {
    expect(PACE_COPY).toMatchObject({
      title: "Ton rythme",
      note: "Ce que tu peux dépenser en plus de ton plan, jour après jour.",
      day: "par jour",
      week: "jusqu’à dimanche",
    });
    expect(PACE_COPY.leftOn("2027-01-04" as IsoDate)).toBe(
      "Il te resterait le 4 janvier",
    );
  });
});

const TODAY = "2026-12-10" as IsoDate;
const DEC = "2026-12" as MonthKey;
const L = X.lines;
const decembre = buildMonthInput(exampleWorld, DEC);
const view = (input: MonthInput, today = TODAY) =>
  breakdownView(input, leftToSpend(input, today));
/** The example with one more row on `lineId`, typed today. */
const withRow = (
  lineId: Id | null,
  amount: number,
  fields: Parameters<typeof row>[0] | object = {},
): MonthInput => ({
  ...decembre,
  transactions: [
    ...decembre.transactions,
    row({
      date: TODAY,
      accountId: X.accounts.compteCourant,
      lineId,
      amount,
      ...fields,
    }),
  ],
});
const rowsOf = (v: ReturnType<typeof view>) =>
  v.rows.map((r) => [r.label, r.amount]);
const EXAMPLE_ROWS = [
  ["Marge prévue", 55235],
  ["Reporté de novembre", 1800],
  ["Hors plan", -4250],
  ["Dépassements", -2000],
];

describe("breakdownView (D’où vient ton reste)", () => {
  it("the example: 552,35 + 18 − 42,50 − 20 = 507,85 €, each row with its details", () => {
    const v = view(decembre);
    expect(v.title).toBe("D’où vient ton reste");
    expect(rowsOf(v)).toEqual(EXAMPLE_ROWS);
    expect(v.rows.map((r) => plain(r.text))).toEqual([
      "552,35 €",
      "+18 €",
      "−42,50 €",
      "−20 €",
    ]);
    // The plan in pencil, what happened in ink.
    expect(v.rows.map((r) => r.planned)).toEqual([true, false, false, false]);
    expect(
      v.rows.map((r) => r.details.map((x) => [x.label, plain(x.text)])),
    ).toEqual([
      [
        ["Revenus prévus", "+2 580 €"],
        ["Dépenses à date fixe", "−1 188,48 €"],
        ["Épargne", "−329,17 €"],
        ["Dépenses au fil du mois", "−510 €"],
      ],
      [
        ["Cadeaux, reporté de novembre", "+30 €"],
        ["Novembre, modifié après clôture", "−12 €"],
      ],
      expect.arrayContaining([["Pharmacie", "−7,40 €"]]),
      [["Sorties", "−20 €"]],
    ]);
    expect(v.rows[1]?.spoken).toBe("Reporté de novembre, plus 18 euros.");
    expect(v.total).toMatchObject({
      label: "Reste à dépenser",
      amount: 50785,
      spoken: "Reste à dépenser, 507 euros 85.",
    });
    expect(plain(v.total.text)).toBe("507,85 €");
    expect(v.note).toBe(
      "Un achat prévu ne le fait pas bouger. Tes comptes montrent plus, car ils gardent aussi l’argent des mois passés.",
    );
  });

  it("a detail opens its line, or the operation that has none", () => {
    const v = view(decembre);
    const opens = (key: string, label: string) => {
      const found = v.rows
        .find((r) => r.key === key)
        ?.details.find((x) => x.label === label);
      return found && restOpens(found);
    };
    expect(opens("unplanned", "Pharmacie")).toEqual({
      kind: "transaction",
      id: X.transactions.pharmacie,
    });
    expect(opens("over", "Sorties")).toEqual({ kind: "line", id: L.sorties });
    expect(opens("margin", "Épargne")).toBeNull();
  });

  it("a bill, an income and a saving that came in different: a row each, alone", () => {
    // Électricité 71,20 for 68; the meal vouchers 190 for 180; the provision 20 for 29,17.
    expect(rowsOf(view(withRow(L.electricite, 7120)))).toEqual([
      ...EXAMPLE_ROWS,
      ["Écart sur les factures", -320],
    ]);
    const income = {
      ...decembre,
      transactions: decembre.transactions.map((t) =>
        t.lineId === L.titresRestaurant && t.date >= "2026-12-05"
          ? { ...t, amount: 19000 }
          : t,
      ),
    };
    expect(rowsOf(view(income))).toEqual([
      ...EXAMPLE_ROWS,
      ["Écart sur les revenus", 1000],
    ]);
    const saved = view(withRow(L.provision, 2000, { type: "transfer" }));
    expect(rowsOf(saved)).toEqual([
      ...EXAMPLE_ROWS,
      ["Écart sur l’épargne", 917],
    ]);
    expect(saved.rows.at(-1)?.details).toMatchObject([
      { label: "Provision assurance auto", amount: 917, lineId: L.provision },
    ]);
  });

  it("an income with no line is in the incomes' difference, under its name", () => {
    const named = view(
      withRow(null, 5000, { type: "income", name: "Vide-grenier" }),
    );
    expect(rowsOf(named)).toEqual([
      ...EXAMPLE_ROWS,
      ["Écart sur les revenus", 5000],
    ]);
    expect(named.rows.at(-1)?.details.map((x) => x.label)).toEqual([
      "Vide-grenier",
    ]);
    expect(
      view(withRow(null, 5000, { type: "income" })).rows.at(-1)?.details[0]
        ?.label,
    ).toBe("Revenu");
  });

  it("what a pot can't cover of its bill is in the bills' difference", () => {
    // Téléphone, 15,99 €, paid from a pot that holds 10 €.
    const pot = decembre.pots[0];
    if (!pot) throw new Error("no pot");
    const short = {
      ...decembre,
      lines: decembre.lines.map((l) =>
        l.id === L.telephone ? { ...l, paidFromPotId: pot.id } : l,
      ),
      pots: decembre.pots.map((p) =>
        p.id === pot.id ? { ...p, balance: 1000, owedBack: 0 } : p,
      ),
    };
    const v = view(short);
    expect(v.rows[0]?.amount).toBe(55235 + 1599);
    expect(v.rows.at(-1)).toMatchObject({
      label: "Écart sur les factures",
      amount: -599,
      details: [{ label: "Téléphone", amount: -599 }],
    });
    expect(v.total.amount).toBe(50785 + 1000);
  });

  it("a refund on no line gives back; a short month says Il manque, with no minus", () => {
    expect(
      view(withRow(null, 10000, { type: "refund" })).rows.find(
        (r) => r.key === "unplanned",
      ),
    ).toMatchObject({ amount: 5750 });
    const short = view(withRow(null, 56000)).total;
    expect(short).toMatchObject({
      label: "Il manque",
      amount: -5215,
      spoken: "Il manque 52 euros 15.",
    });
    expect(plain(short.text)).toBe("52,15 €");
  });

  it("the first month: the margin holds what was on the accounts", () => {
    const first = exampleInput(DEC, startOn("2026-12-15"), {
      transactions: [row({ date: "2026-12-16" as IsoDate, amount: 700 })],
    });
    const v = view(first, "2026-12-16" as IsoDate);
    expect(rowsOf(v)).toEqual([
      ["Marge prévue", 88100],
      ["Hors plan", -700],
    ]);
    expect(
      v.rows[0]?.details.map((x) => [x.label, x.amount, x.planned]),
    ).toEqual([
      ["Sur tes comptes au 15 décembre", 120000, false],
      ["Dépenses à date fixe", -1600, true],
      ["Épargne", -10000, true],
      ["Dépenses au fil du mois", -20300, true],
    ]);
    expect(v.total.amount).toBe(87400);
  });

  it("Plan and the sheet show the same Marge prévue, after an override, a new line and a move", () => {
    const s = new TestStore(exampleWorld, TODAY);
    const check = () => {
      const plan = planBundle(s.state, { today: TODAY, month: DEC });
      const { margin } = planSummary(
        planFor(DEC, plan.ctx),
        openingOf(DEC, plan.ctx.rules),
      );
      const v = view(monthInputFor(s.state, DEC));
      expect(v.rows[0]).toMatchObject({ key: "margin", amount: margin });
      return margin;
    };
    const before = check();
    s.ok({
      type: "lineOverride.put",
      lineId: L.carburant,
      month: DEC,
      body: { amount: 10000 },
    });
    expect(check()).toBe(before - 2000);
    const coiffeur = s.get("line", L.coiffeur);
    if (!coiffeur) throw new Error("no line");
    s.put("line", {
      ...coiffeur,
      id: "0193a5b2-7c00-7000-8000-0000000e00aa",
      name: "Piscine",
      amount: 1500,
    });
    expect(check()).toBe(before - 3500);
    s.ok({
      type: "plan.move",
      body: {
        month: DEC,
        fromLineId: L.coiffeur,
        toLineId: L.sorties,
        amount: 2000,
      },
    });
    expect(check()).toBe(before - 3500);
  });

  it("holds on any budget: the rows add up to the figure, and each to its details; none is 0 €", () => {
    fc.assert(
      fc.property(anyBudget, ({ input, today }) => {
        const figures = leftToSpend(input, today);
        const v = breakdownView(input, figures);
        const sum = (list: readonly { amount: number }[]) =>
          list.reduce((total, r) => total + r.amount, 0);
        expect(sum(v.rows)).toBe(figures.forecast);
        expect(v.total.amount).toBe(figures.forecast);
        const margin = planSummary(
          planFor(input.month, input),
          openingOf(input.month, input.rules),
        ).margin;
        expect(v.rows.find((r) => r.key === "margin")?.amount ?? 0).toBe(
          margin,
        );
        for (const r of v.rows) {
          expect(r.amount).not.toBe(0);
          expect(sum(r.details)).toBe(r.amount);
          expect(r.details.every((x) => x.amount !== 0)).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });
});
