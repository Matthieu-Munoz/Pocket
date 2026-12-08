// GET check-in (roadmap §2.4; engine checkin.ts; docs/spec/02-concepts.md#weekly-check-in).
import { z } from "zod";
import { centsSchema } from "../domain/common";
import { idSchema, isoDateSchema } from "../domain/primitives";
import { transactionSchema } from "../domain/transactions";
import { dueItemSchema } from "./months";

export const checkInQuerySchema = z.object({
  /** Any day of the week to review (default: this week). */
  week: isoDateSchema.optional(),
});
export type CheckInQuery = z.input<typeof checkInQuerySchema>;

/** engine `weekReview()`. */
export const weekReviewSchema = z.object({
  week: z.object({ start: isoDateSchema, end: isoDateSchema }),
  /** Weekly lines: spent this week vs the weekly amount. */
  weeklyLines: z.array(
    z.object({ lineId: idSchema, planned: centsSchema, spent: centsSchema }),
  ),
  /** Everything spent this week (expenses − refunds, pot-paid excluded). */
  spent: centsSchema,
  /** Hors plan expenses this week, to give a line. */
  unplanned: z.array(transactionSchema),
  /** Bills and income due next week. */
  dueNextWeek: z.array(dueItemSchema),
  /** The default account's balance in Pocket, to compare with the bank. */
  balanceCheck: z
    .object({ accountId: idSchema, balance: centsSchema })
    .nullable(),
});
export type WeekReview = z.infer<typeof weekReviewSchema>;
