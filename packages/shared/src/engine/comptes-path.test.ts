import { describe, expect, it } from "vitest";
import { addDays, type IsoDate } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { ownMonthExpense } from "../fixtures/own-month";
import { accountBalance } from "./balances";
import {
  accountPast,
  accountTimeline,
  pointAtDay,
  stepReading,
} from "./comptes-path";

const account = W.accounts.find((a) => a.id === X.accounts.compteCourant);
if (!account) throw Error("missing account");
const today = W.today;
const recent = {
  ...account,
  startingDate: addDays(today, -3),
  startingBalance: 9000,
};
const expense = ownMonthExpense({
  accountId: recent.id,
  date: recent.startingDate,
  amount: 1500,
});
const transfer = {
  ...expense,
  type: "transfer" as const,
  toAccountId: X.accounts.livretA,
  date: addDays(today, -2),
  amount: 900,
};
const rows = [
  expense,
  transfer,
  {
    ...transfer,
    accountId: transfer.toAccountId,
    toAccountId: recent.id,
    amount: 200,
  },
  { ...transfer, toAccountId: recent.id, amount: 1200 },
  {
    ...expense,
    type: "adjustment" as const,
    date: addDays(today, -1),
    amount: -45,
  },
  { ...expense, beforePocket: true },
  { ...expense, deletedAt: expense.createdAt },
  { ...expense, date: addDays(recent.startingDate, -1) },
];

describe("real points", () => {
  it("includes the first day and ignores deleted, held-before-Pocket and internal movements", () => {
    const past = accountPast(recent, rows, today);
    expect(past.map((p) => p.balance)).toEqual([7500, 6800, 6755]);
    expect(past.map((p) => p.items.map((i) => i.amount))).toEqual([
      [-1500],
      [-900, 200],
      [-45],
    ]);
    for (const point of past)
      expect(point.balance).toBe(accountBalance(recent, rows, point.day));
  });
  it("caps history at thirty days and omits the past on opening day", () => {
    expect(
      accountPast({ ...recent, startingDate: today }, rows, today),
    ).toEqual([]);
    const past = accountPast(
      { ...recent, startingDate: addDays(today, -50) },
      [{ ...expense, date: addDays(today, -31) }],
      today,
    );
    expect(past).toHaveLength(30);
    expect(past[0]).toMatchObject({
      day: addDays(today, -30),
      balance: 7500,
      real: true,
    });
    expect(past.at(-1)?.day).toBe(addDays(today, -1));
  });
});
const point = (day: IsoDate, balance: number, real = false) => ({
  day,
  balance,
  real,
  items: [],
  undated: 0,
});
const path = {
  points: [
    point(today, 6755, true),
    {
      ...point(today, 6600),
      items: [{ id: "due", label: "Électricité", amount: -155 }],
    },
    { ...point(addDays(today, 1), 6597), undated: -3 },
  ],
  undated: -3,
};
const timeline = accountTimeline(recent, rows, today, path, () => "Loyer");
it("keeps due and overdue items on a separate point today and reconciles each signed row", () => {
  expect(timeline.todayIndex).toBe(3);
  expect(timeline.points.slice(3)).toEqual(path.points);
  expect(timeline.upcoming).toEqual([
    { day: today, id: "due", label: "Électricité", amount: -155 },
  ]);
  expect(timeline.end.balance).toBe(
    6755 +
      timeline.upcoming.reduce((s, i) => s + i.amount, 0) +
      timeline.undated,
  );
  expect(timeline.points[0]?.items[0]?.label).toBe("Loyer");
});
it("on the last day both points are readable, even without history", () => {
  const last = accountTimeline(
    { ...recent, startingDate: today },
    [],
    today,
    {
      points: [
        point(today, 9000, true),
        { ...point(today, 8999), undated: -1 },
      ],
      undated: -1,
    },
    () => "",
  );
  expect(last.todayIndex).toBe(0);
  expect(last.end.balance).toBe(8999);
  expect(pointAtDay(last.points, today, "planned")).toBe(1);
  expect(pointAtDay(last.points, today, "real")).toBe(0);
  expect(stepReading(last.points, 0, "next")).toBe(1);
  expect(stepReading(last.points, 1, "previous")).toBe(0);
});
it("steps by point but pages by calendar week across the double reading", () => {
  const points = [
    ...timeline.points,
    ...Array.from({ length: 7 }, (_, i) => point(addDays(today, i + 2), 0)),
  ];
  expect(stepReading(points, 2, "weekForward")).toBe(10);
  expect(stepReading(points, 10, "weekBack")).toBe(2);
  expect(stepReading(points, 0, "previous")).toBe(0);
  expect(stepReading(points, 0, "end")).toBe(points.length - 1);
  expect(stepReading(points, 3, "home")).toBe(0);
});
