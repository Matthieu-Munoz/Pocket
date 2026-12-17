// Home's one figure (_Reste à dépenser_, the forecast) as spending and the plan
// change, and what each account has left beside it.
import { describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { accountsLeft } from "../engine/account-left";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { ownMonthWorld } from "../fixtures/own-month";
import { upcomingView } from "../ui/home";
import { homeBundle } from "./home";
import { monthInputWithRules } from "./month-input";
import { TestStore, txRow } from "./testing";

const day = "2026-12-10" as IsoDate;
const main = X.accounts.compteCourant;
const store = () => new TestStore(W, day);
function read(s = store(), today = day) {
  const b = homeBundle(s.state, { today });
  if (b.kind !== "month") throw Error("missing month");
  const { leftToSpend: available, forecast } = b.summary.figures;
  return { ...b, figures: { available, forecast } };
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
  return { ...read(s), state: s.state };
}

describe("Home's figure", () => {
  it("is what is available less what the plan still plans", () => {
    expect(read().figures).toEqual({ available: 78565, forecast: 50785 });
  });

  it("counts a one-time train budget once across Home, its breakdown and the account", () => {
    const s = store();
    const month = "2026-12" as MonthKey;
    const train = "0193a5b2-7c00-7000-8000-0000000e0002" as Id;
    const accountForecast = (b: ReturnType<typeof read>) =>
      accountsLeft(
        monthInputWithRules(s.state, b.rules, month),
        b.accounts,
        b.defaultAccountId,
        b.summary,
      ).get(main)?.left;
    const before = read(s);
    const balance = accountForecast(before);
    if (balance == null) throw Error("missing main account");
    s.put("line", {
      ...s.get("line", X.lines.carburant),
      id: train,
      name: "Train",
      defaultAccountId: main,
      frequency: "once",
      startMonth: month,
      anchorMonth: month,
      amount: 6000,
    });
    const planned = read(s);
    const forecast = before.figures.forecast - 6000;
    expect(planned.pace).toMatchObject({ day: "17,22 €", week: "68,90 €" });
    for (const [paid, payment] of [
      [0, 0],
      [4000, 4000],
      [6000, 2000],
    ] as const) {
      if (payment) {
        s.put(
          "transaction",
          txRow({
            id: `0193a5b2-7c00-7000-8000-0000000e${paid}` as Id,
            accountId: main,
            amount: payment,
            date: day,
            lineId: train,
          }),
        );
      }
      const b = read(s);
      expect(b.figures).toEqual({
        available: before.figures.available - paid,
        forecast,
      });
      expect(b.pace).toEqual(planned.pace);
      expect(b.breakdown?.total.amount).toBe(forecast);
      expect(b.breakdown?.rows.reduce((sum, row) => sum + row.amount, 0)).toBe(
        forecast,
      );
      expect(accountForecast(b)).toBe(balance - 6000);
    }
  });

  it("only spending beyond the remaining plan lowers it", () => {
    expect(spend(X.lines.carburant).figures).toEqual({
      available: 77565,
      forecast: 50785,
    });
    expect(spend(X.lines.carburant, 4000).figures.forecast).toBe(49785);
    expect(spend(null).figures.forecast).toBe(49785);
    expect(spend(X.lines.sorties).figures.forecast).toBe(49785);
    expect(spend(X.lines.electricite, 6500).figures.forecast).toBe(51085);
  });

  it("follows a flexible plan that changes, and leaves what is available alone", () => {
    const s = store();
    s.ok({
      type: "lineOverride.put",
      month: "2026-12" as MonthKey,
      lineId: X.lines.carburant,
      body: { amount: 18000 },
    });
    expect(read(s).figures).toEqual({ available: 78565, forecast: 40785 });
  });

  it("is short before the money runs out", () => {
    const short = spend(null, 60000);
    expect(short.figures).toEqual({ available: 18565, forecast: -9215 });
    expect(short.pace).toBeNull();
    expect(spend(null, 90000).figures.forecast).toBe(-39215);
  });

  it("stays the same with no main account", () => {
    const before = read().figures;
    const s = store();
    s.ok({ type: "account.archive", id: main });
    expect(read(s).figures.forecast).toBe(before.forecast);
  });

  it("counts the voucher card's January in its own month, not in December", () => {
    const d = "2027-01-03" as IsoDate;
    const b = read(new TestStore(ownMonthWorld(2), d), d);
    expect(b.figures.forecast).toBe(48785);
    expect(b.pace?.week).toBeNull();
  });
});

it("charges what is still planned to the line's account, even if another account paid", () => {
  const b = spend(X.lines.courses);
  const left = accountsLeft(
    monthInputWithRules(b.state, b.rules, b.info.month),
    b.accounts,
    b.defaultAccountId,
    b.summary,
  );
  expect(left.get(main)?.left).toBe(124360);
  expect(left.get(X.accounts.carteTitresRestaurant)?.left).toBe(6280);
});

it("an income to come shows its plus sign", () => {
  const item = read().summary.due.find((d) => d.kind === "income");
  if (!item) throw Error("no income");
  expect(upcomingView(item, { name: "Salaire" }, day).amount).toMatch(/^\+/);
});
