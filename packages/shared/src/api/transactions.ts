// Transactions and tags routes (roadmap §2.4; docs/design/screens/activity.md).
import { z } from "zod";
import { hasNoNul, NO_NUL } from "../domain/common";
import { idSchema, isoDateSchema, monthKeySchema } from "../domain/primitives";
import {
  TRANSACTION_TYPES,
  tagSchema,
  transactionSchema,
} from "../domain/transactions";
import { queryBoolSchema, queryIntSchema, queryListSchema } from "./query";

/** The _Type_ filter's values: the transaction types, and _Avant Pocket_ (entries with `beforePocket`). */
export const TRANSACTION_TYPE_FILTERS = [
  ...TRANSACTION_TYPES,
  "beforePocket",
] as const;
export const transactionTypeFilterSchema = z.enum(TRANSACTION_TYPE_FILTERS);
export type TransactionTypeFilter = z.infer<typeof transactionTypeFilterSchema>;

/** Results load in pages of 50 (patterns § Results). */
export const TRANSACTIONS_PAGE_SIZE = 50;

/**
 * GET transactions. With `month` and nothing else: that budget month. Any
 * search or filter searches every month unless `from`/`to` are set.
 * Filters follow patterns § Filters: AND across chips, OR within one; the
 * list filters take one value or several.
 */
export const transactionsListQuerySchema = z.object({
  month: monthKeySchema.optional(),
  /** Description, line, group, tag, account and pot names, amount (`12,40`, `12.40`, `12`). */
  q: z.string().refine(hasNoNul, NO_NUL).trim().min(1).optional(),
  /** _Ligne_: these lines (OR _Hors plan_ when `unplanned` is set too). */
  lineId: queryListSchema(idSchema).optional(),
  /** _Étiquette_: transactions with any of these tags. */
  tagId: queryListSchema(idSchema).optional(),
  /** _Compte_: either side of a transfer; OR the pots in `potId`. */
  accountId: queryListSchema(idSchema).optional(),
  /** _Compte_ (a pot): out of, into, or paying from these pots. */
  potId: queryListSchema(idSchema).optional(),
  /** _Type_: any of these. */
  type: queryListSchema(transactionTypeFilterSchema).optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  /** Cents. */
  min: queryIntSchema.optional(),
  max: queryIntSchema.optional(),
  /** _Hors plan_: expenses and refunds without a line (a choice of the _Ligne_ chip). */
  unplanned: queryBoolSchema.optional(),
  /** Soft-deleted ones too (undo, sync). */
  deleted: queryBoolSchema.optional(),
  cursor: z.string().refine(hasNoNul, NO_NUL).min(1).optional(),
  /** Default `TRANSACTIONS_PAGE_SIZE`, at most 500. */
  limit: queryIntSchema.optional(),
});
export type TransactionsListQuery = z.input<typeof transactionsListQuerySchema>;

export const transactionsListResponseSchema = z.object({
  /** Newest first. */
  transactions: z.array(transactionSchema),
  nextCursor: z.string().nullable(),
});
export type TransactionsListResponse = z.infer<
  typeof transactionsListResponseSchema
>;

/**
 * What the server did besides saving: `lineGone` (its line was deleted, saved
 * as hors plan), `closedMonth` (it changed a closed month: the difference was
 * carried into the open month).
 */
export const TRANSACTION_NOTES = ["lineGone", "closedMonth"] as const;
export const transactionNoteSchema = z.enum(TRANSACTION_NOTES);
export type TransactionNote = z.infer<typeof transactionNoteSchema>;

export const transactionResponseSchema = z.object({
  transaction: transactionSchema,
  notes: z.array(transactionNoteSchema),
});
export type TransactionResponse = z.infer<typeof transactionResponseSchema>;

export const tagsListResponseSchema = z.object({ tags: z.array(tagSchema) });
export type TagsListResponse = z.infer<typeof tagsListResponseSchema>;
