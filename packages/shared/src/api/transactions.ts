// Transactions and tags routes (roadmap §2.4; docs/design/screens/activity.md).
import { z } from "zod";
import { idSchema, isoDateSchema, monthKeySchema } from "../domain/primitives";
import { tagSchema, transactionSchema } from "../domain/transactions";
import { queryBoolSchema, queryIntSchema } from "./query";

/**
 * GET transactions. With `month` and nothing else: that budget month. Any
 * search or filter searches every month unless `from`/`to` are set.
 */
export const transactionsListQuerySchema = z.object({
  month: monthKeySchema.optional(),
  /** Description, line name, tag, account name, amount (`12,40`, `12.40`, `12`). */
  q: z.string().trim().min(1).optional(),
  lineId: idSchema.optional(),
  /** Tag name. */
  tag: z.string().trim().min(1).optional(),
  accountId: idSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  /** Cents. */
  min: queryIntSchema.optional(),
  max: queryIntSchema.optional(),
  /** Hors plan only. */
  unplanned: queryBoolSchema.optional(),
  /** Soft-deleted ones too (undo, sync). */
  deleted: queryBoolSchema.optional(),
  cursor: z.string().min(1).optional(),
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
