// GET/PATCH setup, POST setup/before-pocket (roadmap §2.4;
// docs/design/screens/setup.md, docs/spec/02-concepts.md#first-month-after-setup).
import { z } from "zod";
import {
  centsSchema,
  positiveCentsSchema,
  timestampSchema,
} from "../domain/common";
import { firstMonthStartSchema } from "../domain/months";
import { idSchema } from "../domain/primitives";
import { setupStepSchema } from "../domain/settings";
import { transactionSchema } from "../domain/transactions";

export const setupStateSchema = z.object({
  /** The first unfinished step; null when setup is done. */
  step: setupStepSchema.nullable(),
  doneAt: timestampSchema.nullable(),
});
export type SetupState = z.infer<typeof setupStateSchema>;

/** Move to a step, or finish setup (`done: true`). */
export const setupPatchSchema = z.object({
  step: setupStepSchema.nullable().optional(),
  done: z.literal(true).optional(),
});
export type SetupPatch = z.infer<typeof setupPatchSchema>;

/**
 * Step 6: dated lines that already happened this month (planned amount,
 * editable) and what was already spent day to day, as one total
 * (`lineId: null`, counted as hors plan) or per spending line.
 */
export const beforePocketRequestSchema = z.object({
  lines: z.array(z.object({ lineId: idSchema, amount: positiveCentsSchema })),
  spent: z.array(
    z.object({ lineId: idSchema.nullable(), amount: positiveCentsSchema }),
  ),
});
export type BeforePocketRequest = z.infer<typeof beforePocketRequestSchema>;

/**
 * The last step of setup, and the restart (`month.begin`, owner round 4): the
 * balances, the lines still to come, the amounts changed for this month and
 * the income already received for the next one.
 */
export const monthBeginSchema = z.object({
  /** Every account in use of the kinds that count (current, cash, meal vouchers), once each. */
  balances: z.array(z.object({ accountId: idSchema, balance: centsSchema })),
  /** The lines ticked: still to come. */
  kept: z.array(idSchema),
  amounts: z.array(z.object({ lineId: idSchema, amount: centsSchema.min(0) })),
  early: z.array(z.object({ lineId: idSchema, amount: positiveCentsSchema })),
});
export type MonthBegin = z.infer<typeof monthBeginSchema>;

export const monthBeginResponseSchema = z.object({
  start: firstMonthStartSchema,
});
export type MonthBeginResponse = z.infer<typeof monthBeginResponseSchema>;

/** The before-Pocket entries created (`beforePocket: true`). */
export const beforePocketResponseSchema = z.object({
  transactions: z.array(transactionSchema),
});
export type BeforePocketResponse = z.infer<typeof beforePocketResponseSchema>;
