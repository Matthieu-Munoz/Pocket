import type { Account } from "../domain/accounts";
import {
  addDays,
  type Cents,
  diffDays,
  type IsoDate,
} from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { accountBalance } from "./balances";

// Only the part of Home's contract used here. Both today's readings keep
// their original position, even on a last day with no dated items.
export type Reading = {
  day: IsoDate;
  balance: Cents;
  real: boolean;
  items: { id: string; label: string; amount: Cents }[];
  undated: Cents;
};
export type AccountForecast = { points: readonly Reading[]; undated: Cents };

type Name = (row: Transaction) => string;

function movements(account: Account, rows: Transaction[], label: Name) {
  return rows.flatMap((row) => {
    const amount = accountBalance(account, [row]) - account.startingBalance;
    return amount === 0 ? [] : [{ id: row.id, label: label(row), amount }];
  });
}

/** End-of-day balances before today. Read the older ledger just once. */
export function accountPast(
  account: Account,
  rows: Transaction[],
  today: IsoDate,
  label: Name = (row) => row.name ?? "",
): Reading[] {
  const first = addDays(
    today,
    -Math.min(30, diffDays(account.startingDate, today)),
  );
  if (first >= today) return [];
  const byDay = new Map<IsoDate, Transaction[]>();
  for (const row of rows) {
    if (row.date < first || row.date >= today) continue;
    if (row.accountId !== account.id && row.toAccountId !== account.id)
      continue;
    const day = byDay.get(row.date) ?? [];
    day.push(row);
    byDay.set(row.date, day);
  }
  let balance = accountBalance(account, rows, addDays(first, -1));
  const points: Reading[] = [];
  for (let day = first; day < today; day = addDays(day, 1)) {
    const items = movements(account, byDay.get(day) ?? [], label);
    for (const item of items) balance += item.amount;
    points.push({ day, balance, real: true, items, undated: 0 });
  }
  return points;
}

export function upcomingItems(path: AccountForecast) {
  return path.points.flatMap((p) =>
    p.real ? [] : p.items.map((item) => ({ ...item, day: p.day })),
  );
}

export function accountTimeline(
  account: Account,
  rows: Transaction[],
  today: IsoDate,
  path: AccountForecast,
  label: Name,
) {
  const [now, ...planned] = path.points;
  if (!now?.real || now.day !== today)
    throw new RangeError("Expected today's real account balance");
  const past = accountPast(account, rows, today, label);
  const actual = {
    ...now,
    items: movements(
      account,
      rows.filter((row) => row.date === today),
      label,
    ),
  };
  return {
    todayIndex: past.length,
    points: [...past, actual, ...planned],
    upcoming: upcomingItems(path),
    undated: path.undated,
    end: planned.at(-1) ?? actual,
  };
}

export function pointAtDay(
  points: readonly Reading[],
  day: IsoDate,
  preference: "real" | "planned",
) {
  const index = points.findIndex((p) => p.day >= day);
  if (index < 0) return points.length - 1;
  return preference === "planned" && points[index + 1]?.day === day
    ? index + 1
    : index;
}

export function stepReading(
  points: readonly Reading[],
  index: number,
  step: "next" | "previous" | "home" | "end" | "weekForward" | "weekBack",
) {
  const last = points.length - 1;
  switch (step) {
    case "home":
      return 0;
    case "end":
      return last;
    case "previous":
      return Math.max(0, index - 1);
    case "next":
      return Math.min(last, index + 1);
    case "weekForward":
    case "weekBack": {
      const current = points[index];
      if (!current) throw new RangeError("No account reading at that index");
      return pointAtDay(
        points,
        addDays(current.day, step === "weekForward" ? 7 : -7),
        "real",
      );
    }
  }
}
