import { describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { leftToSpend, lineProgress } from "../engine/month";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { ownMonthWorld } from "../fixtures/own-month";
import { unplannedView, upcomingView } from "../ui/home";
import { homeForecast } from "../ui/home-forecast";
import { accountBreakdown } from "../ui/home-pages";
import { homeBundle } from "./home";
import { TestStore, txRow } from "./testing";

const day = "2026-12-10" as IsoDate;
const main = X.accounts.compteCourant;
const store = () => new TestStore(W, day);
function read(s = store(), today = day) {
  const b = homeBundle(s.state, { today });
  if (b.kind !== "month" || !b.forecast)
    throw Error("missing current forecast");
  return { ...b, forecast: b.forecast };
}
function spend(lineId: Id | null, amount = 1000, accountId = main) {
  const s = store();
  s.put(
    "transaction",
    txRow({
      id: "0193a5b2-7c00-7000-8000-0000000e0001" as Id,
      accountId,
      amount,
      date: day,
      lineId,
    }),
  );
  return read(s);
}
describe("Home's current plan", () => {
  it("spreads what the plan leaves of 800 € over ten days: 552,20 ÷ 10, × 4 through Sunday", () => {
    const { summary } = read();
    const input = buildMonthInput(W, summary.month);
    input.range = { ...input.range, end: "2026-12-19" as IsoDate, days: 15 };
    const carry = input.carried.find(
      (c) => c.intoMonth === summary.month && c.reason === "lateChange",
    );
    if (!carry) throw Error("missing December carry");
    input.carried = [
      {
        ...carry,
        amount: 80000 - leftToSpend({ ...input, carried: [] }, day).leftToSpend,
      },
    ];
    const figures = leftToSpend(input, day);
    const f = homeForecast(
      input,
      {
        ...summary,
        range: input.range,
        figures,
        monthLines: lineProgress(input, day),
      },
      main,
      false,
    );
    expect(f).toMatchObject({
      available: 80000,
      // 277,80 planned for the whole month, less Courses' 30 € of the cut days.
      remaining: 24780,
      hero: { amount: 55220, summary: { perDay: "55,22 €", week: "220,88 €" } },
      paceLabel: "Par jour, pendant 10 jours",
    });
  });
  it("shows all three distinct amounts, and reconciles every breakdown", () => {
    const { forecast: f, accountPages } = read();
    expect(f).toMatchObject({
      available: 78565,
      remaining: 27780,
      calculation: "785,65 € disponibles − 277,80 € prévus",
      paceLabel: "Par jour, pendant 26 jours",
      hero: {
        amount: 50785,
        label: "Au 4 janvier si tu suis le plan",
        summary: { perDay: "19,53 €", week: "78,13 €" },
      },
      adjust: false,
    });
    expect(
      f.breakdown.rows
        .find((r) => r.key === "carried")
        ?.children?.map((r) => [r.amount, r.month]),
    ).toEqual([
      [3000, "2026-11"],
      [-1200, "2026-11"],
    ]);
    for (const view of [
      f.breakdown,
      ...(accountPages?.recap ?? []).map(accountBreakdown),
    ]) {
      const parts = view.rows.filter(
        (r) => !r.subtotal && r.key !== "left" && !r.detail,
      );
      expect(parts.reduce((sum, r) => sum + r.amount, 0)).toBe(
        view.rows.at(-1)?.amount,
      );
      for (const row of parts)
        if (row.children)
          expect(row.children.reduce((sum, r) => sum + r.amount, 0)).toBe(
            row.amount,
          );
    }
  });
  it("keeps the subtraction on the forecast and explains the pace separately", () => {
    const f = read().forecast;
    expect(f.hero.spoken).toContain(
      "785 euros 65 disponibles moins 277 euros 80 prévus",
    );
    expect(f.hero.summary?.spoken).toContain(f.paceLabel);
    expect(f.breakdown.note).toMatch(/revenus.*attente/i);
    expect(f.breakdown.note).toContain("déjà déduites");
    expect(f.breakdown.note).toContain("suis ton plan");
  });
  it("does not repeat zeroes or the same available and planned amount", () => {
    const f = spend(null, 50785).forecast;
    expect(f.hero.sentence).toBe("Ton plan utilise tout le budget.");
    expect(f.calculation.match(/277,80/g)).toHaveLength(1);
    // Nothing left to spend: no pace, though 277,80 € are still available.
    expect(f.hero.summary).toBeNull();
    expect(f.paceLabel).toBe("Il ne reste rien à dépenser.");
    const empty = spend(null, 78565).forecast;
    expect(empty.hero.summary).toBeNull();
    expect(empty.paceLabel).toBe("Il ne reste rien à dépenser.");
    expect(empty.calculation).toContain("277,80 € encore prévus");
  });
  it("when the plan is spent, available and forecast coincide", () => {
    const s = store();
    for (const [i, r] of read().summary.lines.entries()) {
      if (r.planned <= r.spent) continue;
      s.put(
        "transaction",
        txRow({
          id: ("0193a5b2-7c00-7000-8000-0000000e000" + i) as Id,
          accountId: main,
          amount: r.planned - r.spent,
          date: day,
          lineId: r.lineId,
        }),
      );
    }
    const f = read(s).forecast;
    expect(f.available).toBe(f.hero.amount);
    expect(f.calculation).toBe("Tout ce qui reste est disponible.");
  });
  it("only spending beyond the remaining plan lowers the forecast", () => {
    expect(spend(X.lines.carburant).forecast).toMatchObject({
      available: 77565,
      remaining: 26780,
      hero: { amount: 50785 },
    });
    expect(spend(X.lines.carburant, 4000).forecast.hero.amount).toBe(49785);
    expect(spend(null).forecast.hero.amount).toBe(49785);
    expect(spend(X.lines.sorties).forecast.hero.amount).toBe(49785);
    expect(spend(X.lines.electricite, 6500).forecast.hero.amount).toBe(51085);
  });
  it("updates the forecast independently when only a flexible plan changes", () => {
    const s = store();
    s.ok({
      type: "lineOverride.put",
      month: "2026-12" as MonthKey,
      lineId: X.lines.carburant,
      body: { amount: 18000 },
    });
    expect(read(s).forecast).toMatchObject({
      available: 78565,
      hero: { amount: 40785 },
    });
  });
  it("separates projected and existing deficits", () => {
    const f = spend(null, 60000).forecast;
    expect(f).toMatchObject({
      adjust: true,
      hero: {
        amount: -9215,
        look: "over",
        shortfall: 9215,
        button: null,
        sentence: "Il manque 92,15 € pour tenir le plan.",
      },
    });
    expect(f.breakdown.move).toBe(9215);
    expect(
      f.breakdown.rows
        .find((r) => r.key === "remaining")
        ?.children?.some((r) => r.target === "override"),
    ).toBe(true);
    const over = spend(null, 90000).forecast;
    expect(over.calculation).toMatch(
      /^Budget dépassé de 114,35.€.*277,80.€ encore prévus/,
    );
    expect(over.paceLabel).toBe("Il ne reste rien à dépenser.");
    expect(over.breakdown).toMatchObject({
      contributor: { spoken: "Tu as dépensé 942 euros 50 hors plan" },
      move: 39215,
    });
    expect(over.hero).toMatchObject({
      amount: -39215,
      sentence: "Il manque 392,15 € pour tenir le plan.",
      contributor: null,
      button: null,
      shortfall: 39215,
      summary: null,
    });
  });
  it("charges remaining plan to the line account, even if another account paid", () => {
    const b = spend(X.lines.courses);
    expect(b.accountPages?.pages[0]?.figures.left).toBe(124360);
    expect(b.accountPages?.recap[1]?.figures.left).toBe(6280);
  });
  it("distinguishes the voucher card's January from the budget's December", () => {
    const d = "2027-01-03" as IsoDate;
    const b = read(new TestStore(ownMonthWorld(2), d), d);
    expect(b.forecast.hero.amount).toBe(48785);
    expect(b.forecast.hero.summary?.week).toBeNull();
    const card = b.accountPages?.recap[1];
    if (!card) throw Error("missing meal card");
    expect(
      accountBreakdown(card).rows.find((r) => r.key === "remaining")
        ?.children?.[0]?.month,
    ).toBe("2027-01");
    expect(b.accountPages?.recap[1]).toMatchObject({
      until: "2027-02-01",
      figures: { left: 18350 },
    });
  });
  it("keeps the forecast with no main account and warns about unassigned lines", () => {
    const s = store();
    s.ok({ type: "account.archive", id: main });
    expect(read(s).forecast.breakdown.note).toMatch(/sans compte/i);
  });
  it("makes refunds without expenses visible and distinguishes income", () => {
    expect(unplannedView({ count: 0, amount: -1200 }).visible).toBe(true);
    const { summary } = read();
    const item = summary.due.find((d) => d.kind === "income");
    if (!item) throw Error("no income");
    expect(upcomingView(item, { name: "Salaire" }, day).amount).toMatch(/^\+/);
  });
});
