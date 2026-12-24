// Home forecasts are derived, never written back to the plan or the ledger.
import type { Line } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import { accountRules } from "./account-months";
import { addMonths, budgetMonthOf, budgetMonthRange } from "./calendar";
import {
  dueItems,
  inputOfMonth,
  lineProgress,
  lineRoom,
  planOrder,
} from "./month";
import { potAvailable, spendFromPot } from "./pots";
import type { DueItem, LineProgress, MonthInput } from "./types";

export type ForecastItem = {
  line: Line;
  month: MonthKey;
  amount: Cents;
  due?: DueItem;
  covered?: Cents;
};
export type AccountLeft = {
  balance: Cents;
  incomeToCome: Cents;
  transfersIn: Cents;
  committedToCome: Cents;
  transfersOut: Cents;
  remaining: Cents;
  left: Cents;
  items: ForecastItem[];
  transfers: { amount: Cents; account?: string; item?: ForecastItem }[];
};

/** A completed or over-budget line cannot offset another line's plan. */
export function remainingPlan(
  lines: Map<string, Line>,
  progress: readonly LineProgress[],
): ForecastItem[] {
  return progress.flatMap((p) => {
    const line = lines.get(p.lineId);
    const amount = Math.max(0, lineRoom(p));
    return line && amount > 0 ? [{ line, amount, month: p.month }] : [];
  });
}

/** Allocate a shared pot once, in the same order as leftToSpend. */
export function forecastDues(
  input: MonthInput,
  items: DueItem[],
): (ForecastItem & { due: DueItem })[] {
  const available = new Map(input.pots.map((p) => [p.id, potAvailable(p)]));
  const lines = new Map(input.lines.map((l) => [l.id, l]));
  const order = planOrder(input);
  return items
    .filter((d) => d.status === "due" || d.status === "upcoming")
    .sort((a, b) =>
      a.month === b.month ? order(a, b) : a.month < b.month ? -1 : 1,
    )
    .flatMap((due) => {
      const line = lines.get(due.lineId);
      if (!line) return [];
      const id = line.kind === "bill" ? line.paidFromPotId : null;
      const room = id ? (available.get(id) ?? 0) : 0;
      const { fromPot, fromBudget } = spendFromPot(room, due.planned);
      if (id) available.set(id, room - fromPot);
      return [
        { line, due, month: due.month, amount: fromBudget, covered: fromPot },
      ];
    });
}

export function accountsLeft(
  input: MonthInput,
  accounts: readonly { id: Id; balance: Cents }[],
  mainId: Id | null,
  summary: {
    today: IsoDate;
    due: DueItem[];
    lines: LineProgress[];
    monthLines?: LineProgress[];
  },
): Map<Id, AccountLeft> {
  const { today } = summary;
  const result = new Map<Id, AccountLeft>();
  const cycles = new Map<Id, ReturnType<typeof budgetMonthRange>>();
  const byId = new Map(input.accounts.map((a) => [a.id, a]));
  for (const { id, balance } of accounts) {
    if (byId.get(id)?.kind === "loan") continue;
    const rules = accountRules(byId.get(id), input.rules);
    cycles.set(id, budgetMonthRange(budgetMonthOf(today, rules), rules));
    result.set(id, {
      balance,
      incomeToCome: 0,
      transfersIn: 0,
      committedToCome: 0,
      transfersOut: 0,
      remaining: 0,
      left: balance,
      items: [],
      transfers: [],
    });
  }
  const lines = new Map(input.lines.map((l) => [l.id, l]));
  const potAccounts = new Map(input.pots.map((p) => [p.id, p.accountId]));
  const payer = (line: Line) => line.defaultAccountId ?? mainId;
  // A receiving account may run past the paying account's month. Include
  // each outstanding occurrence only once, through each endpoint's own date.
  const due = [...summary.due];
  const latest = [...cycles.values()].reduce(
    (end, r) => (r.end > end ? r.end : end),
    today,
  );
  if (summary.monthLines) {
    const seen = new Set(due.map((d) => d.lineId + d.month));
    for (
      let month = addMonths(input.month, -1);
      month <= addMonths(budgetMonthOf(latest, input.rules), 1);
      month = addMonths(month, 1)
    ) {
      if (!input.rules[0] || month < input.rules[0].fromMonth) continue;
      for (const d of dueItems(inputOfMonth(input, month), today)) {
        if (
          d.dueDate >= today &&
          d.dueDate <= latest &&
          !seen.has(d.lineId + d.month)
        )
          due.push(d);
      }
    }
  }
  const within = (id: Id | null | undefined, day: IsoDate) =>
    id && day <= (cycles.get(id)?.end ?? "") ? result.get(id) : undefined;
  for (const item of forecastDues(
    input,
    due.filter((d) => d.dueDate <= latest),
  )) {
    const { line, amount, covered } = item;
    const date = item.due.dueDate;
    const a = within(payer(line), date);
    if (a) {
      if (line.kind === "income") a.incomeToCome += amount;
      else a.committedToCome += amount;
      a.items.push(item);
    }
    if (line.kind === "savings" && line.potId) {
      const target = within(potAccounts.get(line.potId), date);
      if (target) {
        target.transfersIn += amount;
        target.transfers.push({ amount, item });
      }
    }
    if (covered && line.paidFromPotId) {
      const source = within(potAccounts.get(line.paidFromPotId), date);
      if (source) {
        source.transfersOut += covered;
        source.transfers.push({ amount: -covered, item });
      }
    }
  }
  // The full unspent plan for the account's own month. A transaction
  // already moved the actual paying account, whichever line it used.
  const months = new Set(
    [...result.keys()].map((id) =>
      budgetMonthOf(today, accountRules(byId.get(id), input.rules)),
    ),
  );
  for (const month of months) {
    for (const item of remainingPlan(
      lines,
      month === input.month
        ? (summary.monthLines ?? summary.lines)
        : lineProgress(inputOfMonth(input, month), today),
    )) {
      const id = payer(item.line);
      if (
        !id ||
        budgetMonthOf(today, accountRules(byId.get(id), input.rules)) !== month
      )
        continue;
      const a = result.get(id);
      if (a) {
        a.remaining += item.amount;
        a.items.push(item);
      }
    }
  }
  for (const t of input.pendingTransfers) {
    if (t.doneAt !== null || t.deletedAt !== null) continue;
    const from = result.get(t.fromAccountId);
    const to = result.get(t.toAccountId);
    if (from) {
      from.transfersOut += t.amount;
      from.transfers.push({
        amount: -t.amount,
        account: byId.get(t.toAccountId)?.name,
      });
    }
    if (to) {
      to.transfersIn += t.amount;
      to.transfers.push({
        amount: t.amount,
        account: byId.get(t.fromAccountId)?.name,
      });
    }
  }
  for (const a of result.values()) {
    a.left =
      a.balance +
      a.incomeToCome +
      a.transfersIn -
      a.committedToCome -
      a.transfersOut -
      a.remaining;
  }
  return result;
}
