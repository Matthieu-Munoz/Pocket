// Accounts and pots routes (roadmap §2.4).
import { z } from "zod";
import { accountSchema } from "../domain/accounts";
import { centsSchema } from "../domain/common";
import { idSchema } from "../domain/primitives";
import { transactionSchema } from "../domain/transactions";
import { queryBoolSchema } from "./query";

/** An account with its balance today (a loan: what is still owed). */
export const accountWithBalanceSchema = accountSchema.extend({
  balance: centsSchema,
});
export type AccountWithBalance = z.infer<typeof accountWithBalanceSchema>;

export const accountsListQuerySchema = z.object({
  /** Archived accounts only (default: active only). */
  archived: queryBoolSchema.optional(),
});
export type AccountsListQuery = z.input<typeof accountsListQuerySchema>;

export const accountsListResponseSchema = z.object({
  accounts: z.array(accountWithBalanceSchema),
});
export type AccountsListResponse = z.infer<typeof accountsListResponseSchema>;

/**
 * POST accounts/:id/correct: the balance the bank shows. Creates an adjustment
 * dated today for the difference (on a pot when `potId` is given).
 */
export const accountCorrectRequestSchema = z.object({
  balance: centsSchema,
  potId: idSchema.optional(),
  transactionId: idSchema.optional(),
});
export type AccountCorrectRequest = z.infer<typeof accountCorrectRequestSchema>;

export const accountCorrectResponseSchema = z.object({
  /** Null when the balance was already right (_C’est le même solde_). */
  transaction: transactionSchema.nullable(),
  account: accountWithBalanceSchema,
});
export type AccountCorrectResponse = z.infer<
  typeof accountCorrectResponseSchema
>;
