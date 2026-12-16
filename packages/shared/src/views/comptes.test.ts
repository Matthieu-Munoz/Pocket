import { expect, it } from "vitest";
import { addDays, type Id } from "../domain/primitives";
import { accountsLeft } from "../engine/account-left";
import { accountRules } from "../engine/account-months";
import { budgetMonthOf, budgetMonthRange } from "../engine/calendar";
import { dueItems, lineProgress } from "../engine/month";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { ownMonthWorld } from "../fixtures/own-month";
import { stateFromWorld } from "../fixtures/state-from-world";
import { comptesView, warningSlip } from "../ui/comptes/overview";
import { accountsBundle } from "./accounts";
import { comptesRead } from "./comptes";
import type { ForecastReader } from "./comptes-transfer";
import { monthInputFor } from "./month-input";

const {
  compteCourant: main,
  livretA: bank,
  carteTitresRestaurant: card,
} = X.accounts;
const state = stateFromWorld(W);
const b = accountsBundle(state, { today: W.today });
const input = monthInputFor(state, b.current);
// Until Ha, use the actual accountsLeft endpoints as a fixture. No daily
// interpolation or Home ordering lives in Comptes.
const fixture: ForecastReader = (input, id, b) => {
  const lines = lineProgress(input, b.today);
  const left = accountsLeft(input, b.accounts, b.defaultAccountId, {
    today: b.today,
    lines,
    monthLines: lines,
    due: dueItems(input, b.today),
  }).get(id);
  const rules = accountRules(
    b.accounts.find((a) => a.id === id),
    b.rules,
  );
  const last = budgetMonthRange(budgetMonthOf(b.today, rules), rules).end;
  if (!left) throw Error("missing account");
  const delta = left.left - left.balance;
  return {
    points: [
      {
        day: b.today,
        balance: left.balance,
        real: true,
        items: [],
        undated: 0,
      },
      { day: last, balance: left.left, real: false, items: [], undated: delta },
    ],
    undated: delta,
  };
};

it("uses all three exact totals, includes loose money once and preserves the pending badge", () => {
  const view = comptesRead(state, W.today, fixture);
  expect(view.everyday.total?.amount).toBe(166585);
  expect(view.everyday.lead?.id).toBe(main);
  expect(view.everyday.others).toHaveLength(2);
  expect(view.savings.total.amount).toBe(620000);
  expect(view.savings.accounts[0]).toMatchObject({
    loose: 20332,
    allocate: true,
  });
  expect(view.savings.accounts[0]?.pots).toHaveLength(3);
  expect(view.debts?.total.amount).toBe(447500);
  expect(view.badge.count).toBe(b.pending.length);
  expect(view.line?.todayIndex).toBe(9);
  expect(view.line?.points.at(-1)?.balance).toBe(
    fixture(input, main, b).points.at(-1)?.balance,
  );
});
it("counts a split purchase by the unpaid remainder", () => {
  const withSplit = comptesRead(
    stateFromWorld({ ...W, baselineExcludes: [] }),
    W.today,
    fixture,
  );
  expect(withSplit.debts?.total.amount).toBe(507500);
  expect(withSplit.debts?.rows.at(-1)?.id).toBe(X.lines.ordinateur);
});
it("reads the voucher account's own month on the line and in the detail", () => {
  const other = ownMonthWorld();
  const data = stateFromWorld({
    ...other,
    settings: { ...other.settings, defaultAccountId: card },
  });
  const view = comptesRead(data, W.today, fixture, {
    kind: "account",
    id: card,
  });
  expect(view.everyday.lead?.id).toBe(card);
  expect(view.line?.end.day).toBe("2027-01-01");
  expect(view.detail).toMatchObject({
    kind: "account",
    upcoming: { end: view.line?.end.balance },
    visibility: null,
  });
});
it("keeps all seven pots and a savings main account out of the pocket, hides a lone everyday total and accounts for negatives", () => {
  const template = b.pots[0];
  if (!template) throw Error("no pot");
  const extra = Array.from({ length: 4 }, (_, i) => ({
    ...template,
    id: String(i) as Id,
    balance: 0,
    owedBack: 0,
  }));
  const household = {
    ...b,
    defaultAccountId: bank,
    accounts: b.accounts.filter((a) => a.id === main || a.id === bank),
    pots: [...b.pots, ...extra],
  };
  const one = comptesView(
    household,
    input,
    new Map([[main, fixture(input, main, b)]]),
  );
  expect(one.everyday.lead?.id).toBe(main);
  expect(one.everyday.total).toBeNull();
  expect(one.savings.accounts[0]?.pots).toHaveLength(7);
  expect(one.debts).toBeNull();
  const empty = comptesView(
    { ...household, accounts: household.accounts.filter((a) => a.id === bank) },
    input,
    new Map(),
  );
  expect(empty.everyday.lead).toBeNull();
  expect(empty.line).toBeNull();
  const negative = comptesView(
    {
      ...b,
      accounts: b.accounts.map((a) =>
        a.id === card ? { ...a, balance: -51 } : a,
      ),
    },
    input,
    new Map([[main, fixture(input, main, b)]]),
  );
  expect(negative.everyday.total?.amount).toBe(148235 + 4000 - 51);
});
it("omits archived savings and handles a missing detail after a remote edit", () => {
  const data = stateFromWorld({
    ...W,
    accounts: W.accounts.map((a) =>
      a.id === bank ? { ...a, archivedAt: a.updatedAt } : a,
    ),
  });
  const view = comptesRead(data, W.today, fixture, {
    kind: "pot",
    id: X.pots.voyage,
  });
  expect(view.savings.accounts).toHaveLength(0);
  expect(view.archives).toBe(true);
  expect(view.detail).toEqual({
    kind: "gone",
    message: "Cette poche n’existe plus",
  });
});
it("warns before a second point today without counting it as a pending transfer", () => {
  const negative: ForecastReader = (input, id, b) => {
    const path = fixture(input, id, b);
    return {
      ...path,
      points: path.points.map((p) =>
        p.real ? p : { ...p, day: b.today, balance: -1 },
      ),
    };
  };
  const view = comptesRead(state, W.today, negative);
  expect(view.warnings[0]).toMatchObject({
    detail: "dès aujourd’hui",
    button: "Virer",
    amount: 5000,
  });
  expect(view.badge.count).toBe(b.pending.length);
  const warning = view.warnings[0];
  if (!warning) throw Error("missing warning");
  expect(
    warningSlip(
      { ...warning, day: addDays(b.today, 1), source: null },
      b.today,
    ),
  ).toMatchObject({ detail: "à partir de demain", button: "Voir" });
  expect(
    warningSlip({ ...warning, day: addDays(b.today, 2) }, b.today).detail,
  ).toBe("à partir du 12 déc.");
  expect(
    warningSlip({ ...warning, alreadyBelow: true, overdraft: 3210 }, b.today)
      .detail,
  ).toBe("32,10 € de découvert");
});
