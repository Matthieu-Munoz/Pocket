import type { Id } from "../../domain/primitives";
import type { PendingTransfer } from "../../domain/transfers";
import { capitalize } from "../../format/dates";
import { formatMoney, spokenMoney } from "../../format/money";
import type { AccountsBundle } from "../../views/accounts";
import { pendingExpenseName, pendingRowView } from "../accounts";
import { dayWords } from "../home";
import { stackSlips, transferFact, transferSlip } from "../objects/slips";
import { monthWords, withDe } from "../schedule";
import type { warningSlip } from "./overview";

function fact(b: AccountsBundle, t: PendingTransfer) {
  const pot = b.pots.find((p) => p.id === (t.fromPotId ?? t.toPotId));
  const source = t.sourceTransactionId
    ? b.expenses[t.sourceTransactionId]
    : null;
  const line = source?.lineId && b.lines.find((l) => l.id === source.lineId);
  return transferFact(
    t,
    pot?.name ?? "",
    pendingExpenseName(source, line ? line.name : null),
  );
}

/** The pending id in a deep link can name a transfer inside the count.
 * Bring it forward before stacking. A stale id asks for no focus change. */
export function comptesSlips(
  b: AccountsBundle,
  warnings: readonly ReturnType<typeof warningSlip>[],
  requested?: string,
) {
  const all = [
    ...warnings.map((w) => ({
      ...w,
      id: `low:${w.id}`,
      accountId: w.id,
      more: null,
    })),
    ...b.pending.map((t) => transferSlip(fact(b, t))),
  ];
  const index = requested
    ? all.findIndex((s) => s.id === `transfer:${requested}`)
    : -1;
  const front = all[index];
  if (front && index > 0) {
    all.splice(index, 1);
    all.unshift(front);
  }
  return { ...stackSlips(all), focusId: front?.id ?? null };
}

export type PendingShown =
  | { title: string; detail: string | null }
  | { title: string; amount: string };

/** Re-read the active transfer at press time. The undo of a confirmation
 * must only ever refer to this submit's own transaction id. */
export function pendingReview(
  b: AccountsBundle,
  id: Id,
  transactionId: Id,
  shown?: PendingShown,
) {
  const t = b.pending.find((p) => p.id === id && !p.doneAt && !p.deletedAt);
  if (!t) return null;
  const f = fact(b, t);
  const expense = t.sourceTransactionId
    ? b.expenses[t.sourceTransactionId]
    : null;
  const account = b.accounts.find(
    (a) => a.id === (f.out ? t.toAccountId : t.fromAccountId),
  )?.name;
  if (!account || !f.pot) return null;
  const from = f.out ? f.pot : account;
  const to = f.out ? account : f.pot;
  const title = `${capitalize(withDe(from))} à ${to}`;
  const amount = formatMoney(t.amount);
  if (shown) {
    if ("detail" in shown) {
      const slip = transferSlip(f);
      if (shown.title !== slip.title || shown.detail !== slip.detail)
        return null;
    } else if (shown.title !== title || shown.amount !== amount) return null;
  }
  const existing = pendingRowView(
    t,
    { account, pot: f.pot, expense: f.expense, forExpense: f.expense },
    b.current,
  );
  const month = f.month && monthWords(f.month, b.current);
  const reason =
    f.kind === "potRepay"
      ? f.expense
      : month &&
        (f.kind === "leftoverToPot"
          ? `Reste ${withDe(month)}`
          : `Pour couvrir ${month}`);
  return {
    title,
    amount,
    spoken: spokenMoney(t.amount),
    reason,
    /** The purchase behind it, which its name opens. */
    expenseId: expense ? t.sourceTransactionId : null,
    label: f.kind === "potRepay" ? "Payés avec la poche" : null,
    expenseAmount:
      expense && expense.amount !== t.amount
        ? formatMoney(expense.amount)
        : null,
    date: `le ${dayWords(expense?.date ?? f.since)}`,
    done: {
      label: existing.doneLabel,
      command: {
        type: "transfer.done" as const,
        id,
        body: { date: b.today, transactionId },
      },
      undo: { type: "transaction.delete" as const, id: transactionId },
      saved: `${existing.amount} ${f.out ? "vers" : "dans"} ${to}`,
    },
    ignore: {
      label: existing.ignoreLabel,
      command: { type: "transfer.delete" as const, id },
      undo: { type: "transfer.restore" as const, id },
      saved: existing.ignoredMessage,
    },
  };
}
