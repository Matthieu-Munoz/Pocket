// Pending transfers (roadmap §2.2 `pending_transfers`;
// docs/design/patterns.md#pots-and-pending-transfers).
import { z } from "zod";
import { positiveCentsSchema, rowFields, timestampSchema } from "./common";
import { idSchema, isoDateSchema, monthKeySchema } from "./primitives";

/**
 * potRepay: an expense paid from a pot, the pot repays the account.
 * leftoverToPot: a month's leftover sent to a pot at close.
 * coverFromPot: a negative leftover covered from a pot at close.
 */
export const PENDING_TRANSFER_KINDS = [
  "potRepay",
  "leftoverToPot",
  "coverFromPot",
] as const;
export const pendingTransferKindSchema = z.enum(PENDING_TRANSFER_KINDS);
export type PendingTransferKind = z.infer<typeof pendingTransferKindSchema>;

export const pendingTransferSchema = z.object({
  ...rowFields,
  kind: pendingTransferKindSchema,
  fromAccountId: idSchema,
  fromPotId: idSchema.nullable(),
  toAccountId: idSchema,
  toPotId: idSchema.nullable(),
  amount: positiveCentsSchema,
  /** potRepay: the pot-paid expense. */
  sourceTransactionId: idSchema.nullable(),
  /** leftoverToPot / coverFromPot: the closed month; potRepay: the expense's budget month. */
  sourceMonth: monthKeySchema.nullable(),
  /** Set by C’est fait, with the transfer it created. */
  doneAt: timestampSchema.nullable(),
  transferTransactionId: idSchema.nullable(),
  /**
   * Soft delete: _Supprimer_ (undo restores it), or its pot-paid expense
   * deleted. Defaults to null so a phone's cache from before Phase 4 still reads.
   */
  deletedAt: timestampSchema.nullable().default(null),
});
export type PendingTransfer = z.infer<typeof pendingTransferSchema>;

export type EffectiveTransfer = PendingTransfer & {
  /** Derived for merged confirmations only. A real bank transfer may
   * exceed what the pot funded. Never stored, exchanged or exported. */
  potContribution?: number;
};

/** POST /api/transfers/pending/:id/done: creates the transfer transaction (client id optional). */
export const pendingTransferDoneSchema = z.object({
  date: isoDateSchema,
  transactionId: idSchema.optional(),
});
export type PendingTransferDone = z.infer<typeof pendingTransferDoneSchema>;

/** PATCH /api/transfers/pending/:id: the amount actually moved (undone rows only). */
export const pendingTransferPatchSchema = z.object({
  amount: positiveCentsSchema,
});
export type PendingTransferPatch = z.infer<typeof pendingTransferPatchSchema>;
