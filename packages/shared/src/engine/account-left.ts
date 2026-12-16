// What is left on each account until its month ends (Home's account pages;
// docs/superpowers/specs/2026-12-16-home-account-pages-design.md § The figure).
// _Reste à dépenser_ is the budget's one pool and belongs to no account; this
// reads one account's own balance and what is still to come on it.
import type { Cents, Id, IsoDate } from "../domain/primitives";
import { dueToday, planOrder } from "./month";
import { potAvailable } from "./pots";
import type { MonthInput } from "./types";

export type AccountLeft = {
  balance: Cents;
  /** Income lines still to come on it this month. */
  incomeToCome: Cents;
  /** Pending transfers into it: not in the balance yet. */
  transfersIn: Cents;
  /** Bills and savings lines still to come on it, less what a pot pays. */
  committedToCome: Cents;
  /** Pending transfers out of it: still in the balance. */
  transfersOut: Cents;
  /** balance + incomeToCome + transfersIn − committedToCome − transfersOut. */
  left: Cents;
};

/**
 * Each given account's `AccountLeft`, by id. `input` is today's budget month.
 * Still to come: `dueToday`'s unsettled items, so a line whose account has its
 * own month is read in that month. A line with no account is on the main one
 * (`mainId`). Spending lines are not subtracted, as in `leftToSpend`; a bill
 * paid from a pot counts only for what the pot can't cover, the bills drawing
 * on it in plan order whichever account pays.
 */
export function accountsLeft(
  input: MonthInput,
  accounts: readonly { id: Id; balance: Cents }[],
  mainId: Id | null,
  today: IsoDate,
): Map<Id, AccountLeft> {
  const result = new Map<Id, AccountLeft>(
    accounts.map(({ id, balance }) => [
      id,
      {
        balance,
        incomeToCome: 0,
        transfersIn: 0,
        committedToCome: 0,
        transfersOut: 0,
        left: balance,
      },
    ]),
  );
  const lines = new Map(input.lines.map((l) => [l.id, l]));
  const available = new Map(input.pots.map((p) => [p.id, potAvailable(p)]));
  for (const item of dueToday(input, today).sort(planOrder(input))) {
    if (item.status !== "due" && item.status !== "upcoming") continue;
    const line = lines.get(item.lineId);
    if (!line) continue;
    let amount = item.planned;
    if (line.kind === "bill" && line.paidFromPotId !== null) {
      const inPot = available.get(line.paidFromPotId) ?? 0;
      const fromPot = Math.min(Math.max(inPot, 0), amount);
      available.set(line.paidFromPotId, inPot - fromPot);
      amount -= fromPot;
    }
    const accountId = line.defaultAccountId ?? mainId;
    const of = accountId === null ? undefined : result.get(accountId);
    if (!of) continue;
    if (line.kind === "income") of.incomeToCome += amount;
    else of.committedToCome += amount;
  }
  for (const t of input.pendingTransfers) {
    if (t.doneAt !== null || t.deletedAt !== null) continue;
    const from = result.get(t.fromAccountId);
    const to = result.get(t.toAccountId);
    if (from) from.transfersOut += t.amount;
    if (to) to.transfersIn += t.amount;
  }
  for (const a of result.values()) {
    a.left =
      a.balance +
      a.incomeToCome +
      a.transfersIn -
      a.committedToCome -
      a.transfersOut;
  }
  return result;
}
