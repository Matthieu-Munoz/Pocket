// GET check-in (roadmap §2.4; engine checkin.ts; docs/spec/02-concepts.md#weekly-check-in).
import { z } from "zod";
import { centsSchema, timestampSchema } from "../domain/common";
import { idSchema, isoDateSchema, monthKeySchema } from "../domain/primitives";
import { transactionSchema } from "../domain/transactions";
import { dueItemSchema } from "./months";

export const checkInQuerySchema = z.object({
  /** Any day of the week to review (default: this week). */
  week: isoDateSchema.optional(),
});
export type CheckInQuery = z.input<typeof checkInQuerySchema>;

/** _Laisser hors plan_ on a purchase, and its undo (D14). */
export const unplannedKeepRequestSchema = z.object({
  transactionId: idSchema,
});
export type UnplannedKeepRequest = z.infer<typeof unplannedKeepRequestSchema>;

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
  /**
   * The month in one line (_Reste à dépenser en décembre_, _par jour
   * jusqu’au 4 janvier_): the budget month `today` falls in (Phase 6).
   */
  monthReminder: z.object({
    month: monthKeySchema,
    /** Available, never shown (`LeftToSpend`). */
    leftToSpend: centsSchema,
    /** _Reste à dépenser_, the same amount as Home's. */
    forecast: centsSchema,
    perDay: centsSchema,
    /** The budget month's last day. */
    monthEnd: isoDateSchema,
  }),
  /** Closed months whose late-change carry was written during the week. */
  lateChanges: z
    .array(
      z.object({
        fromMonth: monthKeySchema,
        intoMonth: monthKeySchema,
        amount: centsSchema,
      }),
    )
    .default([]),
  /**
   * When the week straddles two budget months: each month's part of it, in
   * order (_Du 1er au 4 janvier en décembre, du 5 au 7 en janvier._).
   */
  straddle: z
    .array(
      z.object({
        month: monthKeySchema,
        start: isoDateSchema,
        end: isoDateSchema,
      }),
    )
    .nullable()
    .default(null),
  /** Setup finished during the week: the day it did (_Depuis tes premiers pas_). */
  firstWeek: isoDateSchema.nullable().default(null),
  /** When the week's check-in was marked done, if it was. */
  doneAt: timestampSchema.nullable().default(null),
});
export type WeekReview = z.infer<typeof weekReviewSchema>;

/** POST check-in/done (and sync kind `checkIn.done`): _Terminer_. */
export const checkInDoneRequestSchema = z.object({
  /** Any day of the week; stored as its Monday. */
  week: isoDateSchema,
});
export type CheckInDoneRequest = z.infer<typeof checkInDoneRequestSchema>;
