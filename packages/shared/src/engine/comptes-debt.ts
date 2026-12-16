// The repaid bars on Comptes. AccountsBundle already holds the two progress
// readings. Only the end month needs a second look: loanProgress counts equal
// payments, while À venir uses the amounts on the schedule.
import type { Line } from "../domain/lines";
import type { Cents, Id, MonthKey } from "../domain/primitives";
import type { AccountsBundle } from "../views/accounts";
import { lineMonthOf, lineRules } from "./account-months";
import { addMonths, monthsBetween } from "./calendar";
import { rowsOfMonth } from "./month";
import { parisDayOf } from "./paris-day";
import { earlierOccurrences, instalmentProgress, loanProgress } from "./pots";
import { lastMonthOf, lineRuns, planFor } from "./schedule";
import type { MonthInput, PlannedLine } from "./types";

export type DebtTrial = {
  extra: Cents;
  payment: Cents;
  end: MonthKey;
  monthsEarlier: number;
};

export type DebtRow = {
  kind: "loan" | "instalment";
  /** Account id for a loan, line id for a split purchase. */
  id: Id;
  name: string;
  lineId: Id | null;
  remaining: Cents;
  paidOff: boolean;
  /** Fraction repaid. Outline only if the total is unknown. */
  level: number | null;
  made: number | null;
  total: number | null;
  /** Usual monthly amount while the payment line is live. */
  payment: Cents | null;
  end: MonthKey | null;
  planEnd: MonthKey | null;
  discrepancy: boolean;
  trials: DebtTrial[];
};

// Same horizon as loanProgress. Walk only this loan's lines, once for all
// three amounts. Keep the actual plan for any earlier payment and extend the
// repayment line past its end if there is still money to pay.
const MAX_MONTHS_AHEAD = 1200;

// A second bill can settle a loan after its usual repayment line has ended.
// Exhaust the actual schedule before estimating any additional payments.
function lastPayment(lines: Line[], input: MonthInput): MonthKey | null {
  let last = addMonths(input.month, -1);
  for (const line of lines) {
    let end =
      line.frequency === "once" ? line.anchorMonth : lastMonthOf(line, input);
    if (line.archivedAt !== null) {
      const archived = lineMonthOf(line, parisDayOf(line.archivedAt), input);
      if (end === null || archived < end) end = archived;
    }
    if (end === null) return null;
    if (end > last) last = end;
  }
  return last;
}

function payoff(
  line: Line,
  remaining: Cents,
  input: MonthInput,
  earlier: PlannedLine[],
  canTry: boolean,
): Pick<DebtRow, "end" | "trials"> {
  const lines = input.lines.filter(
    (l) => l.kind === "bill" && l.loanAccountId === line.loanAccountId,
  );
  const schedule = { ...input, lines, groups: [], carried: [] };
  const last = lastPayment(lines, input);
  const extended = { ...schedule, lines: [{ ...line, endMonth: null }] };
  const mayExtend = line.archivedAt === null && line.frequency !== "once";
  const options = canTry
    ? [5000, 10000].map((extra) => ({ extra, end: null as MonthKey | null }))
    : [];
  let payments = 0;
  let adjustable = 0;
  let left = remaining;
  for (let i = 0; i < MAX_MONTHS_AHEAD; i += 1) {
    const month = addMonths(input.month, i);
    // À venir counts an earlier occurrence still due on another calendar in
    // today's budget month. Settled rows already reduced the loan balance.
    const beyond = last !== null && month > last;
    if (beyond && !mayExtend && (i > 0 || !earlier.length)) break;
    const planned = planFor(month, beyond && mayExtend ? extended : schedule);
    const due = planned.filter(({ line }) => {
      // Only a separate calendar can have settled a later month already.
      if (i > 0 && lineRules(line, input) === input.rules) return true;
      return !rowsOfMonth({ ...input, month }).some(
        (tx) => tx.lineId === line.id && tx.deletedAt === null,
      );
    });
    if (i === 0) due.unshift(...earlier);
    for (const p of due) {
      if (p.planned <= 0) continue;
      payments += 1;
      left -= p.planned;
      // Trying a different monthly amount keeps a month's own amount intact.
      if (p.line.id === line.id && p.override === null) adjustable += 1;
      if (left <= 0) break;
    }
    for (const option of options) {
      if (option.end === null && left <= adjustable * option.extra)
        option.end = month;
    }
    if (left <= 0) {
      const trials: DebtTrial[] = [];
      if (payments > 1 && adjustable > 0) {
        for (const { extra, end } of options) {
          if (end !== null)
            trials.push({
              extra,
              payment: line.amount + extra,
              end,
              monthsEarlier: monthsBetween(end, month),
            });
        }
      }
      return { end: month, trials };
    }
  }
  return { end: null, trials: [] };
}

/** Today's open loans, then active split purchases, each in list order. */
export function debtRows(bundle: AccountsBundle, input: MonthInput): DebtRow[] {
  const rows: DebtRow[] = [];
  const earlier = earlierOccurrences(input, input.month, bundle.today);
  for (const account of bundle.accounts) {
    if (account.kind !== "loan" || account.archivedAt !== null) continue;
    const remaining = Math.max(0, account.balance);
    const { lineId, paidOff, made, total, payment, endMonth } =
      bundle.loans[account.id] ??
      loanProgress(account, input, remaining, bundle.today);
    const line = input.lines.find((l) => l.id === lineId);
    const original = (total ?? 0) * (payment ?? 0);
    const monthly =
      line?.frequency === "monthly" &&
      lineRuns(line, input.month, bundle.today, input);
    const { end, trials } =
      !paidOff && line && line.amount > 0
        ? payoff(
            line,
            remaining,
            input,
            earlier.filter(
              (p) =>
                p.line.loanAccountId === account.id && p.line.kind === "bill",
            ),
            monthly,
          )
        : { end: null, trials: [] };
    rows.push({
      kind: "loan",
      id: account.id,
      name: account.name,
      lineId,
      remaining,
      paidOff,
      made,
      total,
      payment: monthly ? payment : null,
      level: paidOff
        ? 1
        : original > 0
          ? Math.max(0, 1 - remaining / original)
          : null,
      end,
      planEnd: endMonth,
      trials,
      discrepancy:
        end !== null &&
        endMonth !== null &&
        Math.abs(monthsBetween(endMonth, end)) > 1,
    });
  }
  for (const line of bundle.lines) {
    if (line.instalmentCount === null || line.archivedAt !== null) continue;
    const { made, count, paid, toPay, lastMonth } =
      bundle.instalments[line.id] ?? instalmentProgress(line, input);
    const repaid = Math.max(0, paid);
    rows.push({
      kind: "instalment",
      id: line.id,
      name: line.name,
      lineId: line.id,
      remaining: toPay,
      paidOff: toPay === 0,
      made,
      total: count,
      level: toPay === 0 ? 1 : repaid / (repaid + toPay),
      payment: null,
      end: lastMonth,
      planEnd: lastMonth,
      discrepancy: false,
      trials: [],
    });
  }
  return rows;
}
