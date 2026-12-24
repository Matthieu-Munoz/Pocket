import {
  EXPENSE_NAME_MAX,
  isLate,
  type Transaction,
  type TransactionUpsert,
} from "@pocket/shared";
import {
  buildSave,
  type Draft,
  type DraftContext,
  draftFromTransaction,
} from "../add/draft";
import { readTypedAmount } from "../system/typed-amount";

/** An opening entry is locked. A purchase only dated before the start
 * must remain editable so its date can put it back in the budget. */
export function openingEntry(tx: Transaction, ctx: DraftContext) {
  return tx.beforePocket && isLate(tx.date, tx, ctx) !== true;
}

// Before names were separate, the purchase was recorded in the note.
// Expose it in Nom. Preserve its storage on an unrelated correction.
export function editorStart(tx: Transaction, ctx: DraftContext) {
  const initial = draftFromTransaction(tx, ctx);
  const legacy =
    tx.type !== "transfer" &&
    !tx.name &&
    !!tx.description &&
    tx.description.length <= EXPENSE_NAME_MAX &&
    !openingEntry(tx, ctx);
  return legacy
    ? { ...initial, name: tx.description ?? "", description: "" }
    : initial;
}
export function editorBody(
  draft: Draft,
  ctx: DraftContext,
  tx: Transaction,
):
  | { body: TransactionUpsert; error?: never }
  | { body?: never; error: string } {
  const value = readTypedAmount(draft.amount);
  if ("error" in value) return { error: value.error };
  const result = buildSave(
    draft,
    ctx,
    tx.beforePocket && !openingEntry(tx, ctx)
      ? { ...tx, beforePocket: false }
      : tx,
  );
  if (!result.ok) return { error: result.message };
  const body = result.body;
  if (
    !tx.name &&
    tx.description &&
    body.name === tx.description &&
    body.description === null
  ) {
    body.name = null;
    body.description = tx.description;
  }
  return { body };
}
