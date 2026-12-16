// Budgets made up for the property tests of _Reste à dépenser_ (Home
// redesign, F1 and F2): a known world, then changed amounts, carries, rows on
// and off the plan, pots that run short. Every one is a month the engine can
// meet: the sums must hold whatever comes out.
import fc from "fast-check";
import type { Line, LineOverride } from "../domain/lines";
import type { CarriedEntry } from "../domain/months";
import { addDays, type Id, type IsoDate } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { exampleWorld } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { ownMonthWorld } from "../fixtures/own-month";
import { addMonths } from "./calendar";
import { DEC, exampleInput, JAN, row, startOn } from "./first-month.testkit";
import type { MonthInput } from "./types";

const AT = "2026-12-10T18:00:00.000Z";
const stamps = { createdAt: AT, updatedAt: AT };
const idOf = (space: string, n: number) =>
  `01939a00-0000-7000-8000-${space}${n.toString(16).padStart(8, "0")}` as Id;

const worlds = {
  example: () => buildMonthInput(exampleWorld, DEC),
  january: () => buildMonthInput(exampleWorld, JAN),
  ownMonth: () => buildMonthInput(ownMonthWorld(2), DEC),
  firstMonth: () => exampleInput(DEC, startOn("2026-12-15")),
} satisfies Record<string, () => MonthInput>;

const cents = fc.integer({ min: 1, max: 90000 });
const signed = fc.integer({ min: -40000, max: 40000 });
const pick = fc.nat(99);

const spec = fc.record({
  world: fc.constantFrom(...(Object.keys(worlds) as (keyof typeof worlds)[])),
  day: fc.nat(30),
  overrides: fc.array(fc.tuple(pick, fc.integer({ min: 0, max: 120000 })), {
    maxLength: 4,
  }),
  rollovers: fc.array(fc.tuple(pick, signed), { maxLength: 2 }),
  carries: fc.array(fc.tuple(fc.boolean(), signed), { maxLength: 2 }),
  rows: fc.array(
    fc.record({
      type: fc.constantFrom("expense", "expense", "refund", "income"),
      amount: cents,
      line: fc.option(pick),
      fromPot: fc.option(fc.nat(100)),
      beforePocket: fc.boolean(),
      deleted: fc.constantFrom(false, false, false, true),
    }),
    { maxLength: 8 },
  ),
  // A bill paid from a pot that holds this much.
  potBill: fc.option(fc.tuple(cents, fc.integer({ min: 0, max: 60000 }))),
  // A spending line of another month, for rows on a line the month doesn't plan.
  otherMonth: fc.boolean(),
});

/** A month and a day in it. */
export const anyBudget: fc.Arbitrary<{ input: MonthInput; today: IsoDate }> =
  spec.map((s) => {
    const base = worlds[s.world]();
    const { month, range } = base;
    const lines: Line[] = [...base.lines];
    const spending = lines.find((l) => l.kind === "spending");
    const pot = base.pots[0];
    if (!spending || !pot) throw new Error("the world has no line or no pot");
    if (s.potBill) {
      lines.push({
        ...spending,
        id: idOf("b111", 1),
        name: "Assurance",
        kind: "bill",
        frequency: "monthly",
        amount: s.potBill[0],
        weekDay: null,
        dueDay: 28,
        paidFromPotId: pot.id,
        rollover: false,
      });
    }
    if (s.otherMonth) {
      lines.push({
        ...spending,
        id: idOf("b222", 2),
        name: "Vacances",
        frequency: "once",
        weekDay: null,
        startMonth: addMonths(month, 3),
        endMonth: null,
      });
    }
    const at = <T>(list: readonly T[], n: number) => list[n % list.length] as T;

    const overrides = new Map<Id, LineOverride>(
      base.overrides
        .filter((o) => o.month === month)
        .map((o) => [o.lineId as Id, o]),
    );
    s.overrides.forEach(([n, amount], i) => {
      const { id } = at(lines, n);
      overrides.set(id, {
        ...stamps,
        id: idOf("0e00", i),
        lineId: id,
        month,
        amount,
      });
    });

    const flexible = lines.filter((l) => l.kind === "spending");
    const carry = (
      i: number,
      amount: number,
      reason: CarriedEntry["reason"],
      lineId: Id | null,
    ): CarriedEntry => ({
      ...stamps,
      id: idOf("ca00", i),
      intoMonth: month,
      fromMonth: addMonths(month, -1),
      amount,
      reason,
      lineId,
    });
    const carried = [
      ...base.carried,
      ...s.rollovers.map(([n, amount], i) =>
        carry(i, amount, "rollover", at(flexible, n).id),
      ),
      ...s.carries.map(([late, amount], i) =>
        carry(i + 10, amount, late ? "lateChange" : "leftover", null),
      ),
    ];

    const pendingTransfers: PendingTransfer[] = [...base.pendingTransfers];
    const typed: Transaction[] = s.rows.map((r, i) => {
      const id = idOf("0f00", i);
      const line = r.line === null ? null : at(lines, r.line);
      const covered =
        r.type === "expense" && r.fromPot !== null
          ? Math.floor((r.amount * r.fromPot) / 100)
          : 0;
      const accountId = base.accounts[0]?.id as Id;
      if (covered > 0) {
        pendingTransfers.push({
          ...stamps,
          id: idOf("9e00", i),
          kind: "potRepay",
          fromAccountId: pot.accountId,
          fromPotId: pot.id,
          toAccountId: accountId,
          toPotId: null,
          amount: covered,
          sourceTransactionId: id,
          sourceMonth: month,
          doneAt: null,
          transferTransactionId: null,
          deletedAt: null,
        } as PendingTransfer);
      }
      const typedOn = range.end;
      return row({
        id,
        type: r.type as Transaction["type"],
        amount: r.amount,
        date: typedOn,
        countsFor: month,
        accountId,
        lineId: line?.id ?? null,
        paidFromPotId: covered > 0 ? pot.id : null,
        beforePocket: r.beforePocket,
        deletedAt: r.deleted ? AT : null,
      });
    });

    const potBalance = s.potBill?.[1];
    return {
      input: {
        ...base,
        lines,
        overrides: [...overrides.values()],
        carried,
        pendingTransfers,
        transactions: [...base.transactions, ...typed],
        pots:
          potBalance === undefined
            ? base.pots
            : base.pots.map((p) =>
                p.id === pot.id
                  ? { ...p, balance: potBalance, owedBack: 0 }
                  : p,
              ),
      },
      today: addDays(range.start, Math.min(s.day, range.days - 1)),
    };
  });
