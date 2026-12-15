// The example world with the voucher card on a month of its own (owner round
// 3, design §4): budget on the 5th, the card on another day from décembre.
// _Courses_ is 35 € every Wednesday and _Titres-restaurant_ comes on the 2nd,
// both on the card. For tests of both apps.
import type { IsoDate, MonthKey } from "../domain/primitives";
import { type ExampleWorld, exampleIds, exampleWorld } from "./example-world";

/** `startDay` null: the same world with no account setting. */
export function ownMonthWorld(
  startDay: number | null = 2,
  fromMonth: MonthKey = "2026-12" as MonthKey,
): ExampleWorld {
  const { accounts, lines } = exampleIds;
  return {
    ...exampleWorld,
    accounts: exampleWorld.accounts.map((a) =>
      a.id === accounts.carteTitresRestaurant && startDay !== null
        ? { ...a, monthStart: [{ fromMonth, startDay }] }
        : a,
    ),
    lines: exampleWorld.lines.map((l) =>
      l.id === lines.courses
        ? { ...l, weekDay: 3 }
        : l.id === lines.titresRestaurant
          ? { ...l, dueDay: 2 }
          : l,
    ),
  };
}

/** A live expense row on `fields.lineId`, as a screen would save it but for `countsFor`. */
export function ownMonthExpense(
  fields: Partial<ExampleWorld["transactions"][number]> & { date: IsoDate },
): ExampleWorld["transactions"][number] {
  const at = `${fields.date}T10:00:00.000Z`;
  const base = exampleWorld.transactions.find((t) => t.type === "expense");
  if (!base) throw new Error("the example world has no expense");
  return {
    ...base,
    id: `0193a5b2-7c00-7000-8000-f0000000${fields.date.slice(5, 7)}${fields.date.slice(8)}` as typeof base.id,
    accountId: exampleIds.accounts.carteTitresRestaurant,
    lineId: exampleIds.lines.courses,
    amount: 2000,
    countsFor: null,
    name: null,
    description: null,
    tags: [],
    paidFromPotId: null,
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    createdAt: at,
    updatedAt: at,
    ...fields,
  };
}
