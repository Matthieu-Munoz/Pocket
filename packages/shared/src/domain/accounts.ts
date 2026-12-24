// Accounts (roadmap §2.2 `accounts`, docs/spec/02-concepts.md#account).
import { z } from "zod";
import {
  centsSchema,
  hasNoNul,
  NO_NUL,
  rowFields,
  sortOrderSchema,
  timestampSchema,
} from "./common";
import { SCHEMA_MESSAGES } from "./messages";
import { idSchema, isoDateSchema, ruleMonthSchema } from "./primitives";

export const ACCOUNT_KINDS = [
  "current",
  "savings",
  "mealVoucher",
  "cash",
  "loan",
] as const;
export const accountKindSchema = z.enum(ACCOUNT_KINDS);
export type AccountKind = z.infer<typeof accountKindSchema>;

const nameSchema = z
  .string()
  .refine(hasNoNul, NO_NUL)
  .trim()
  .min(1, { message: SCHEMA_MESSAGES.accountName });

const accountFields = {
  name: nameSchema,
  kind: accountKindSchema,
  /** The balance on `startingDate`. For a loan: what is still owed. */
  startingBalance: centsSchema,
  startingDate: isoDateSchema,
  sortOrder: sortOrderSchema,
};

/**
 * From `fromMonth` on, the account's months start on `startDay`, whatever the
 * budget's (owner round 3, design §4). Null: _Comme le budget_.
 */
export const accountMonthStartSchema = z.object({
  fromMonth: ruleMonthSchema,
  startDay: z.int().min(1).max(31).nullable(),
});
export type AccountMonthStart = z.infer<typeof accountMonthStartSchema>;

export const accountSchema = z.object({
  ...rowFields,
  ...accountFields,
  archivedAt: timestampSchema.nullable(),
  /**
   * The last day the balance was checked against the bank (_Vérifié le_), set
   * by `POST accounts/:id/correct`. Defaults to null so a phone's cache from
   * before Phase 4 still reads.
   */
  checkedOn: isoDateSchema.nullable().default(null),
  /**
   * The account's own month, dated (_Début du mois_); empty, the budget's.
   * Only `account.monthStart` writes it, so create and patch don't take it.
   * Defaults to none so a record from before owner round 3 still reads.
   */
  monthStart: z.array(accountMonthStartSchema).default([]),
  /**
   * Has a page on Home (the star; the main account has one anyway). Only
   * `account.star` writes it, so create and patch don't take it. Defaults to
   * false so a record from before it still reads.
   */
  starred: z.boolean().default(false),
});
export type Account = z.infer<typeof accountSchema>;

export const accountCreateSchema = z.object({
  id: idSchema.optional(),
  ...accountFields,
  sortOrder: sortOrderSchema.optional(),
});
export type AccountCreate = z.infer<typeof accountCreateSchema>;

export const accountPatchSchema = z.object(accountFields).partial();
export type AccountPatch = z.infer<typeof accountPatchSchema>;
