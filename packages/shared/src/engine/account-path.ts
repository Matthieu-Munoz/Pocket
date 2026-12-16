// One account, day by day, from today's balance to its month's end
// (docs/design/components/pocket-objects.md § Account path). It splits what
// `accountsLeft` counts over the days, so its last point is that same figure.
import {
  addDays,
  type Cents,
  diffDays,
  type Id,
  type IsoDate,
} from "../domain/primitives";
import type { AccountLeft } from "./account-left";
import { accountRules } from "./account-months";
import { budgetMonthOf, budgetMonthRange } from "./calendar";
import type { MonthInput } from "./types";

/** Money on a known day, signed: in above zero, out below. */
export type PathItem = {
  id: string;
  label: string;
  amount: Cents;
  /** A transfer to make: counted tomorrow, but its day is the person's. */
  transfer?: true;
};

/**
 * A day's balance. `real`: it happened, or it is today's; else planned: the
 * point before it, plus `items`, plus `undated`.
 */
export type PathPoint = {
  day: IsoDate;
  balance: Cents;
  real: boolean;
  items: PathItem[];
  /** The day's share of the money with no day, signed as `items`. */
  undated: Cents;
};

export type AccountPath = {
  points: PathPoint[];
  /** The money with no day: the points' shares added up, signed as they are. */
  undated: Cents;
  /** The first day the balance is below zero. */
  belowZero: IsoDate | null;
};

export type AccountPathInput = {
  /** Today's budget month. */
  input: MonthInput;
  today: IsoDate;
  /** `accountsLeft` for `input`: every account a path may be asked for. */
  left: ReadonlyMap<Id, AccountLeft>;
};

/**
 * Today's real point, then one planned point a day to the last day of the
 * account's own month:
 *
 * - a dated item on its day; what is due today or overdue, today: a second
 *   point, planned, on the same day;
 * - a transfer to make, tomorrow;
 * - what has no day (what the lines still plan), evenly over the days after
 *   today, the last one taking the cents left by rounding.
 *
 * On the month's last day all of it is today's second point, there even with
 * nothing left to come. No point for a loan or an account not in `left`.
 */
export function accountPath(
  { input, today, left }: AccountPathInput,
  accountId: Id,
): AccountPath {
  const figures = left.get(accountId);
  if (!figures) return { points: [], undated: 0, belowZero: null };
  const rules = accountRules(
    input.accounts.find((a) => a.id === accountId),
    input.rules,
  );
  const { end } = budgetMonthRange(budgetMonthOf(today, rules), rules);
  const daysAfter = diffDays(today, end);
  const { dated, undated } = moves(input, accountId, figures);

  const onDay = new Map<IsoDate, PathItem[]>();
  for (const { day, item } of dated) {
    const wanted = day === "tomorrow" ? addDays(today, 1) : day;
    const held = wanted <= today || daysAfter === 0 ? today : wanted;
    const items = onDay.get(held);
    if (items) items.push(item);
    else onDay.set(held, [item]);
  }

  const points: PathPoint[] = [
    {
      day: today,
      balance: figures.balance,
      real: true,
      items: [],
      undated: 0,
    },
  ];
  let balance = figures.balance;
  const step = (day: IsoDate, share: Cents) => {
    const items = onDay.get(day) ?? [];
    balance = items.reduce((sum, i) => sum + i.amount, balance + share);
    points.push({ day, balance, real: false, items, undated: share });
  };
  if (daysAfter === 0) step(today, undated);
  else {
    if (onDay.has(today)) step(today, 0);
    // `+ 0`: a few cents out, truncated, is −0.
    const each = Math.trunc(undated / daysAfter) + 0;
    for (let n = 1; n < daysAfter; n += 1) step(addDays(today, n), each);
    step(end, undated - each * (daysAfter - 1));
  }
  return {
    points,
    undated,
    belowZero: points.find((p) => p.balance < 0)?.day ?? null,
  };
}

type Move = { day: IsoDate | "tomorrow"; item: PathItem };

/** What `accountsLeft` added up for the account, each amount signed. */
function moves(
  input: MonthInput,
  accountId: Id,
  { items, transfers }: AccountLeft,
): { dated: Move[]; undated: Cents } {
  const dated: Move[] = [];
  let undated = 0;
  const add = (day: Move["day"], id: string, label: string, amount: Cents) => {
    if (amount !== 0) dated.push({ day, item: { id, label, amount } });
  };
  for (const { line, month, amount, due } of items) {
    const signed = line.kind === "income" ? amount : -amount;
    if (due) add(due.dueDate, `${line.id}:${month}`, line.name, signed);
    else undated += signed;
  }
  // A saving that arrives, or the part of a bill a pot pays. The transfers to
  // make come below, with their pots.
  for (const { amount, item } of transfers) {
    if (!item?.due) continue;
    const { line, month, due } = item;
    const side = amount > 0 ? "in" : "pot";
    add(due.dueDate, `${line.id}:${month}:${side}`, line.name, amount);
  }
  const pots = new Map(input.pots.map((p) => [p.id, p.name]));
  for (const t of input.pendingTransfers) {
    if (t.doneAt !== null || t.deletedAt !== null) continue;
    if (t.fromAccountId === t.toAccountId) continue;
    if (t.fromAccountId !== accountId && t.toAccountId !== accountId) continue;
    const out = t.fromPotId !== null;
    const pot = pots.get((out ? t.fromPotId : t.toPotId) as Id) ?? "";
    const label =
      `${out ? "À reprendre de" : "À mettre dans"} la poche ${pot}`.trimEnd();
    const amount = t.toAccountId === accountId ? t.amount : -t.amount;
    if (amount !== 0)
      dated.push({
        day: "tomorrow",
        item: { id: t.id, label, amount, transfer: true },
      });
  }
  return { dated, undated };
}
