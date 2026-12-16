// An account from today's balance to its month's end (docs/design/components/
// pocket-objects.md § Account path).
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  addDays,
  type Id,
  type IsoDate,
  type MonthKey,
} from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { ownMonthWorld } from "../fixtures/own-month";
import {
  recordsFromWorld,
  stateFromRecords,
} from "../fixtures/state-from-world";
import { monthInputFor } from "../views/month-input";
import { listAccountsOf, monthSummaryOf } from "../views/services";
import { type AccountLeft, accountsLeft } from "./account-left";
import {
  type AccountPath,
  type AccountPathInput,
  accountPath,
} from "./account-path";

const d = (s: string) => s as IsoDate;
const A = X.accounts;
const L = X.lines;
const TODAY = d("2026-12-10");
const DEC = "2026-12" as MonthKey;

type World = typeof W;
/** The path's input on a day of décembre, through the same read as Home. */
function read(world: World = W, today = TODAY): AccountPathInput {
  const state = stateFromRecords(recordsFromWorld(world));
  const input = monthInputFor(state, DEC);
  const summary = monthSummaryOf(state, DEC, today);
  if (!summary) throw new Error("no month");
  const left = accountsLeft(
    input,
    listAccountsOf(state),
    A.compteCourant,
    summary,
  );
  return { input, today, left };
}
const withLine = (
  world: World,
  id: Id,
  change: Partial<World["lines"][number]>,
): World => ({
  ...world,
  lines: world.lines.map((l) => (l.id === id ? { ...l, ...change } : l)),
});
const withBalance = (world: World, id: Id, by: number): World => ({
  ...world,
  accounts: world.accounts.map((a) =>
    a.id === id ? { ...a, startingBalance: a.startingBalance + by } : a,
  ),
});
const on = (path: AccountPath, day: string, real = false) => {
  const point = path.points.find((p) => p.day === day && p.real === real);
  if (!point) throw new Error(`no ${day}`);
  return point;
};

/** What every path keeps, whatever the account and the day. */
function holds(path: AccountPath, figures: AccountLeft, today: IsoDate) {
  const [first, ...planned] = path.points;
  expect(first).toEqual({
    day: today,
    balance: figures.balance,
    real: true,
    items: [],
    undated: 0,
  });
  let before = figures.balance;
  let undated = 0;
  for (const p of planned) {
    expect(p.real).toBe(false);
    const items = p.items.reduce((sum, i) => sum + i.amount, 0);
    expect(p.balance).toBe(before + items + p.undated);
    expect(new Set(p.items.map((i) => i.id)).size).toBe(p.items.length);
    before = p.balance;
    undated += p.undated;
  }
  expect(path.points.at(-1)?.balance).toBe(figures.left);
  expect(path.undated).toBe(undated);
  expect(path.belowZero).toBe(
    path.points.find((p) => p.balance < 0)?.day ?? null,
  );
  // One planned point a day, none missing.
  const days = planned.map((p) => p.day);
  days.forEach((day, i) => {
    if (i > 0) expect(day).toBe(addDays(days[i - 1] as IsoDate, 1));
  });
}

describe("the example's current account", () => {
  const path = accountPath(read(), A.compteCourant);

  it("starts on today's balance and ends on the planned one", () => {
    expect(path.points[0]).toMatchObject({ day: TODAY, balance: 148235 });
    expect(path.points.at(-1)).toMatchObject({
      day: "2027-01-04",
      balance: 125360,
    });
    // Today twice (Électricité is due), then the 25 days after it.
    expect(path.points).toHaveLength(27);
    expect(path.belowZero).toBeNull();
  });

  it("what is due today steps down on today's second point", () => {
    expect(on(path, "2026-12-10")).toMatchObject({
      balance: 141435,
      undated: 0,
      items: [{ label: "Électricité", amount: -6800 }],
    });
  });

  it("a transfer to make is tomorrow, named by its pot", () => {
    expect(on(path, "2026-12-11").items).toEqual([
      {
        id: X.pendingTransfers.voyageBilletsDeTrain,
        label: "À reprendre de la poche Voyage",
        amount: 18000,
        transfer: true,
      },
    ]);
  });

  it("dated items on their day, in plan order", () => {
    expect(
      on(path, "2026-12-15").items.map((i) => [i.label, i.amount]),
    ).toEqual([
      ["Netflix", -1349],
      ["Prêt étudiant", -9500],
    ]);
    expect(on(path, "2026-12-28").items.map((i) => i.label)).toEqual([
      "Provision assurance auto",
    ]);
  });

  it("what has no day goes down evenly, the last day taking the cents", () => {
    // 187,10 € of lines over 25 days: 7,48 € a day, then 7,58 €.
    expect(path.undated).toBe(-18710);
    expect(on(path, "2026-12-11").undated).toBe(-748);
    expect(on(path, "2027-01-03").undated).toBe(-748);
    expect(on(path, "2027-01-04").undated).toBe(-758);
  });
});

describe("the other accounts", () => {
  it("nothing due today: one point today", () => {
    const path = accountPath(read(), A.carteTitresRestaurant);
    expect(path.points.filter((p) => p.day === TODAY)).toHaveLength(1);
    expect(path.points.at(-1)?.balance).toBe(5280);
  });

  it("a savings account receives its line and gives back to the spending one", () => {
    const path = accountPath(read(), A.livretA);
    expect(on(path, "2026-12-11").items).toMatchObject([
      { label: "À reprendre de la poche Voyage", amount: -18000 },
    ]);
    expect(on(path, "2026-12-28").items).toMatchObject([
      { label: "Provision assurance auto", amount: 2917 },
    ]);
    expect(path.points.at(-1)?.balance).toBe(604917);
  });

  it("an account's own month ends its path", () => {
    const input = read(ownMonthWorld(11));
    const path = accountPath(input, A.carteTitresRestaurant);
    // 10 December is the card's last day.
    expect(path.points.map((p) => [p.day, p.real])).toEqual([
      [TODAY, true],
      [TODAY, false],
    ]);
    expect(path.points[1]?.balance).toBe(
      input.left.get(A.carteTitresRestaurant)?.left,
    );
  });

  it("a loan, or an unknown account, has no path", () => {
    const none = { points: [], undated: 0, belowZero: null };
    expect(accountPath(read(), A.pretAuto)).toEqual(none);
    expect(accountPath(read(), "x" as Id)).toEqual(none);
  });

  it("a transfer between two pots' sides of one account moves nothing", () => {
    const world = {
      ...W,
      pendingTransfers: W.pendingTransfers.map((p) => ({
        ...p,
        fromAccountId: A.livretA,
        toAccountId: A.livretA,
      })),
    };
    expect(on(accountPath(read(world), A.livretA), "2026-12-11").items).toEqual(
      [],
    );
  });
});

describe("the edges", () => {
  it("an overdue item counts today", () => {
    const path = accountPath(read(W, d("2026-12-13")), A.compteCourant);
    const second = on(path, "2026-12-13");
    expect(second.items.map((i) => i.label)).toEqual([
      "Électricité",
      "Téléphone",
    ]);
  });

  it("on the month's last day, everything left lands today", () => {
    const today = d("2027-01-04");
    const input = read(W, today);
    const path = accountPath(input, A.compteCourant);
    expect(path.points.map((p) => [p.day, p.real])).toEqual([
      [today, true],
      [today, false],
    ]);
    const last = path.points[1];
    expect(last?.items.map((i) => i.label)).toContain(
      "À reprendre de la poche Voyage",
    );
    expect(last?.undated).toBe(path.undated);
    expect(last?.balance).toBe(input.left.get(A.compteCourant)?.left);
  });

  it("the last day has its second point even with nothing left", () => {
    const path = accountPath(read(W, d("2027-01-04")), A.especes);
    expect(path.points).toHaveLength(2);
  });

  it("names the first day below zero", () => {
    // 100 € today, less Électricité 68, Téléphone 15,99 on the 12th and
    // 7,48 a day: 1,05 € on the 12th, −6,43 € on the 13th.
    const poor = withBalance(W, A.compteCourant, -138235);
    const without = { ...poor, pendingTransfers: [] };
    const path = accountPath(read(without), A.compteCourant);
    expect(path.belowZero).toBe("2026-12-13");
    expect(path.points.at(-1)?.balance).toBeLessThan(0);
    const already = withBalance(W, A.compteCourant, -200000);
    expect(accountPath(read(already), A.compteCourant).belowZero).toBe(TODAY);
  });

  it("a bill its pot covers leaves the pot's account, the rest the payer's", () => {
    const world = withLine(W, L.electricite, {
      paidFromPotId: X.pots.provision,
      amount: 20000,
      dueDay: 20,
    });
    const input = read(world);
    const main = on(accountPath(input, A.compteCourant), "2026-12-20").items;
    const pot = on(accountPath(input, A.livretA), "2026-12-20").items;
    expect(main.map((i) => i.amount)).toEqual([-8332]);
    expect(pot.map((i) => i.amount)).toEqual([-11668]);
  });
});

describe("any budget, any day", () => {
  it("each point adds up from the one before and the last is accountsLeft", () => {
    const account = fc.constantFrom(
      A.compteCourant,
      A.carteTitresRestaurant,
      A.especes,
    );
    const line = fc.record({
      amount: fc.integer({ min: 1, max: 90000 }),
      dueDay: fc.integer({ min: 1, max: 31 }),
      defaultAccountId: fc.option(account),
      fromPot: fc.boolean(),
    });
    fc.assert(
      fc.property(
        fc.array(line, {
          minLength: W.lines.length,
          maxLength: W.lines.length,
        }),
        // 10 December to 4 January, the month's last day included.
        fc.integer({ min: 0, max: 25 }),
        fc.option(fc.integer({ min: 1, max: 28 })),
        fc.integer({ min: -200000, max: 50000 }),
        (changes, day, startDay, by) => {
          const base = ownMonthWorld(startDay);
          const world = withBalance(
            {
              ...base,
              lines: base.lines.map((l, i) => {
                const c = changes[i];
                if (!c) return l;
                return {
                  ...l,
                  amount: c.amount,
                  defaultAccountId: c.defaultAccountId,
                  dueDay: l.dueDay === null ? null : c.dueDay,
                  paidFromPotId:
                    l.kind === "bill" && c.fromPot ? X.pots.provision : null,
                };
              }),
            },
            A.compteCourant,
            by,
          );
          const today = addDays(TODAY, day);
          const input = read(world, today);
          for (const [id, figures] of input.left) {
            holds(accountPath(input, id), figures, today);
          }
        },
      ),
      { numRuns: 60 },
    );
  });
});
