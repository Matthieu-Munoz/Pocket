// Transactions and tags (roadmap §2.2 `transactions`, `tags`;
// docs/spec/02-concepts.md#transaction).
import { z } from "zod";
import {
  centsSchema,
  hasNoNul,
  NO_NUL,
  rowFields,
  timestampSchema,
} from "./common";
import { isExpenseEmoji } from "./expense-emoji";
import {
  DESCRIPTION_MAX,
  EXPENSE_NAME_MAX,
  SCHEMA_MESSAGES as M,
  TAG_MAX,
  tooLong,
} from "./messages";
import { idSchema, isoDateSchema, monthKeySchema } from "./primitives";

export const TRANSACTION_TYPES = [
  "expense",
  "income",
  "refund",
  "transfer",
  "adjustment",
] as const;
export const transactionTypeSchema = z.enum(TRANSACTION_TYPES);
export type TransactionType = z.infer<typeof transactionTypeSchema>;

/** How a transaction came to be: typed by hand, logged by an automatic line, or a due item validated. */
export const TRANSACTION_SOURCES = ["manual", "automatic", "due"] as const;
export const transactionSourceSchema = z.enum(TRANSACTION_SOURCES);
export type TransactionSource = z.infer<typeof transactionSourceSchema>;

export const tagNameSchema = z
  .string()
  .refine(hasNoNul, NO_NUL)
  .trim()
  .min(1)
  .max(TAG_MAX, { message: tooLong(TAG_MAX) });

/** Fields a client sends (PUT /api/transactions/:id, sync `tx.upsert`). */
const transactionBodyFields = {
  type: transactionTypeSchema,
  /** More than 0, the sign comes from the type. An adjustment is signed (never 0). */
  amount: centsSchema,
  date: isoDateSchema,
  /** The budget month it counts for, when not the one its date falls in. */
  countsFor: monthKeySchema.nullable(),
  accountId: idSchema,
  /** Transfer out of a pot (with `accountId` its savings account), or an adjustment on a pot. */
  potId: idSchema.nullable(),
  toAccountId: idSchema.nullable(),
  toPotId: idSchema.nullable(),
  lineId: idSchema.nullable(),
  description: z
    .string()
    .refine(hasNoNul, NO_NUL)
    .trim()
    .min(1)
    .max(DESCRIPTION_MAX, { message: tooLong(DESCRIPTION_MAX) })
    .nullable(),
  /**
   * An expense, refund or income's own title, with or without a line: it
   * titles the row in place of the line or _Hors plan_ (owner round; quick
   * add, names everywhere).
   */
  name: z
    .string()
    .refine(hasNoNul, NO_NUL)
    .trim()
    .min(1)
    .max(EXPENSE_NAME_MAX, { message: tooLong(EXPENSE_NAME_MAX) })
    .nullable(),
  /** Its emoji, one of `EXPENSE_EMOJIS` (checked on writes only); shown with its name. */
  emoji: z.string().nullable(),
  /** Expense paid from a pot: it doesn't count in left to spend, a pending transfer repays the account. */
  paidFromPotId: idSchema.nullable(),
  /** Tag names (unique, case-insensitive). */
  tags: z.array(tagNameSchema),
};

type TransactionRuleInput = {
  type?: TransactionType;
  amount?: number;
  accountId?: string;
  potId?: string | null;
  toAccountId?: string | null;
  toPotId?: string | null;
  name?: string | null;
  emoji?: string | null;
};

/** Cross-field rules. Exported for the server's merge-then-validate paths. */
export function checkTransactionRules(
  t: TransactionRuleInput,
  ctx: z.RefinementCtx,
): void {
  const issue = (path: string, message: string) =>
    ctx.addIssue({ code: "custom", path: [path], message });
  if (t.amount !== undefined) {
    if (t.type === "adjustment") {
      if (t.amount === 0) issue("amount", M.amountZero);
    } else if (t.amount <= 0) {
      issue("amount", M.amountNotPositive);
    }
  }
  if (t.type === "transfer") {
    if (!t.toAccountId) {
      issue("toAccountId", M.transferWithoutDestination);
    } else if (
      t.toAccountId === t.accountId &&
      (t.toPotId ?? null) === (t.potId ?? null)
    ) {
      issue("toAccountId", M.transferSameAccount);
    }
  } else if (t.type !== undefined && (t.toAccountId || t.toPotId)) {
    issue(t.toAccountId ? "toAccountId" : "toPotId", M.destinationNotTransfer);
  }
  // An expense, its refund or an income has a name of its own (quick add);
  // a transfer or an adjustment doesn't. A broken client gets the default
  // message.
  if (t.type === "transfer" || t.type === "adjustment") {
    if (t.name != null) issue("name", M.invalidRequest);
    if (t.emoji != null) issue("emoji", M.invalidRequest);
  }
}

export const transactionSchema = z.object({
  ...rowFields,
  ...transactionBodyFields,
  // Rows stored before the owner round (a cached bootstrap) have neither.
  name: transactionBodyFields.name.default(null),
  emoji: transactionBodyFields.emoji.default(null),
  /** Before-Pocket entry: counts in the budget, never in a balance. */
  beforePocket: z.boolean(),
  source: transactionSourceSchema,
  /** For automatic and due entries: the month of the line occurrence it settles. */
  occurrenceMonth: monthKeySchema.nullable(),
  deletedAt: timestampSchema.nullable(),
  /** The client's operation id that created or last changed it (sync idempotency). */
  clientOpId: idSchema.nullable(),
});
// A stored row is parsed without the write rules (`checkTransactionRules`):
// a foreign key set to null later (a pot deleted under a transfer) must not
// make a whole response fail to parse. The input schemas below keep them.
export type Transaction = z.infer<typeof transactionSchema>;

/**
 * PUT /api/transactions/:id body: an idempotent upsert by the client's id.
 * The server sets `source`, `beforePocket`, `occurrenceMonth` and timestamps.
 */
export const transactionUpsertSchema = z
  .object({
    ...transactionBodyFields,
    countsFor: transactionBodyFields.countsFor.default(null),
    potId: transactionBodyFields.potId.default(null),
    toAccountId: transactionBodyFields.toAccountId.default(null),
    toPotId: transactionBodyFields.toPotId.default(null),
    lineId: transactionBodyFields.lineId.default(null),
    description: transactionBodyFields.description.default(null),
    name: transactionBodyFields.name.default(null),
    emoji: transactionBodyFields.emoji
      .refine((e) => e === null || isExpenseEmoji(e))
      .default(null),
    paidFromPotId: transactionBodyFields.paidFromPotId.default(null),
    tags: transactionBodyFields.tags.default([]),
    clientOpId: idSchema.optional(),
    /**
     * With `paidFromPotId`: the client id of the `potRepay` pending transfer
     * this write creates, so a replay or the phone's optimistic copy names the
     * same row (Phase 4 plan, Decisions).
     */
    pendingTransferId: idSchema.optional(),
  })
  .superRefine(checkTransactionRules);
export type TransactionUpsert = z.infer<typeof transactionUpsertSchema>;

export const tagSchema = z.object({ ...rowFields, name: tagNameSchema });
export type Tag = z.infer<typeof tagSchema>;
