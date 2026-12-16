import { expect, it } from "vitest";
import { addDays, type Id } from "../domain/primitives";
import { transactionUpsertSchema } from "../domain/transactions";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import { accountsBundle } from "../views/accounts";
import {
  accountWarnings,
  allocation,
  savingsGroups,
  warningProjection,
  warningSources,
} from "./comptes-warning";

const b = accountsBundle(stateFromWorld(W), { today: W.today });
const {
  compteCourant: main,
  livretA: bank,
  carteTitresRestaurant: other,
} = X.accounts;
const { epargneGenerale: free, voyage: goal, provision: bill } = X.pots;
const paths = (low: number, cash = 10000, source = 10001) =>
  new Map([
    [main, path(cash, low)],
    [other, path(200000, source)],
  ]);
function path(balance: number, planned: number) {
  return {
    points: [
      { day: b.today, real: true, balance },
      { day: b.today, real: false, balance: planned },
      { day: addDays(b.today, 1), real: false, balance: planned + 100 },
    ],
  };
}
const two = {
  ...b,
  accounts: b.accounts.map((a) =>
    a.id === other ? { ...a, kind: "current" as const } : a,
  ),
};

it.each([
  [0, 0],
  [-1, 5000],
  [-5000, 5000],
  [-5001, 10000],
])("strict crossing and whole 50 € at %i", (low, rounded) => {
  const warnings = accountWarnings(b, paths(low));
  if (!rounded) expect(warnings).toEqual([]);
  else
    expect(warnings).toMatchObject([
      {
        id: main,
        day: b.today,
        alreadyBelow: false,
        shortfall: -low,
        rounded,
        source: { potId: free },
        amount: rounded,
      },
    ]);
});
it("distinguishes real overdraft and sorts the main current account ahead of the others", () => {
  const both = paths(-9900, -12, -30);
  expect(
    accountWarnings({ ...two, defaultAccountId: other }, both).map((w) => w.id),
  ).toEqual([other, main]);
  expect(accountWarnings(b, both)).toMatchObject([
    { alreadyBelow: true, shortfall: 9900, overdraft: 12 },
  ]);
  expect(
    accountWarnings({ ...b, defaultAccountId: other }, paths(1, 1, -1)),
  ).toEqual([]);
});
it("uses the first eligible source in each tier, after obligations and keeping a current account positive", () => {
  const sources = warningSources(two, paths(-3));
  expect(sources.map((s) => [s.potId, s.available])).toEqual([
    [free, 408000],
    [null, 20332],
    [goal, 162000],
    [bill, 11668],
    [null, 10000],
  ]);
  expect(
    warningSources(two, paths(-3, 100, 1)).some((s) => s.accountId === other),
  ).toBe(false);
  const small = {
    ...b,
    pots: b.pots.filter((p) => p.id !== free),
    accounts: b.accounts.map((a) =>
      a.id === bank ? { ...a, balance: a.balance - 408000 } : a,
    ),
  };
  expect(accountWarnings(small, paths(-18000))[0]?.source?.potId).toBe(null);
  expect(accountWarnings(small, paths(-21000))[0]?.source?.potId).toBe(goal);
});
it("limits pot money by the actual bank balance and proposes the largest partial source or Voir", () => {
  const low = {
    ...b,
    accounts: b.accounts.map((a) =>
      a.id === bank ? { ...a, balance: 24000 } : a,
    ),
  };
  expect(accountWarnings(low, paths(-9000))[0]).toMatchObject({
    amount: 6000,
    shortfall: 9000,
  });
  const reserved = {
    ...low,
    accounts: low.accounts.map((a) =>
      a.id === bank ? { ...a, balance: 6000 } : a,
    ),
  };
  expect(accountWarnings(reserved, paths(-9000))[0]?.source).toBeNull();
  const none = { ...low, accounts: low.accounts.filter((a) => a.id !== bank) };
  expect(accountWarnings(none, paths(-9000))[0]).toMatchObject({
    amount: 0,
    source: null,
  });
  expect(accountWarnings(b, paths(-500000))[0]).toMatchObject({
    amount: 408000,
    source: { potId: free },
  });
});
it("includes reduced bill cover in the suggested transfer's end and remaining shortage", () => {
  const result = warningProjection(path(20000, -1500));
  expect(result).toEqual({ end: -1400, missing: 1500 });
});
it("sorts only available loose savings into a pot of that same live account", () => {
  expect(savingsGroups(b)[0]?.loose).toBe(20332);
  const body = allocation(b, bank, goal, 20332);
  expect(body).toMatchObject({
    type: "transfer",
    date: b.today,
    accountId: bank,
    toAccountId: bank,
    potId: null,
    toPotId: goal,
    amount: 20332,
  });
  expect(transactionUpsertSchema.safeParse(body).success).toBe(true);
  expect(allocation(b, bank, goal, 1)?.amount).toBe(1);
  for (const amount of [0, 20333, 1.2, -1])
    expect(allocation(b, bank, goal, amount)).toBeNull();
  expect(allocation(b, main, goal, 1)).toBeNull();
  expect(allocation(b, bank, "gone" as Id, 1)).toBeNull();
  expect(
    allocation(
      { ...b, pots: b.pots.map((p) => ({ ...p, archivedAt: p.updatedAt })) },
      bank,
      goal,
      1,
    ),
  ).toBeNull();
});
