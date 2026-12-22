import type { Cents, Id, IsoDate } from "../domain/primitives";
import type { Transaction, TransactionUpsert } from "../domain/transactions";

/**
 * A _Valider_ retried after a lost answer finds the row the first try made
 * (same `transactionId`). When the form changed since (_Montant réel_ or the
 * date), the upsert that rewrites the stored row with them, its account kept,
 * everything else kept (it still counts for the item's month); null when
 * there is nothing to change (wave 3c decision).
 */
export function validateCorrection(
  stored: Transaction,
  form: { amount: Cents; date: IsoDate; accountId: Id },
): TransactionUpsert | null {
  // The account stays the stored one: a plain upsert skips due/validate's
  // checks (a pot's own account, transferSameAccount).
  if (stored.amount === form.amount && stored.date === form.date) return null;
  return {
    type: stored.type,
    amount: form.amount,
    date: form.date,
    countsFor: stored.countsFor,
    accountId: stored.accountId,
    potId: stored.potId,
    toAccountId: stored.toAccountId,
    toPotId: stored.toPotId,
    lineId: stored.lineId,
    description: stored.description,
    name: stored.name,
    emoji: stored.emoji,
    paidFromPotId: stored.paidFromPotId,
    tags: stored.tags,
  };
}
