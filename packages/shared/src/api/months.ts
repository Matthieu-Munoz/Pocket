// Months, due items, moving money and subscriptions (roadmap §2.4; the engine
// result shapes of §2.3 month.ts: LeftToSpend, LineProgress, DueItem).
import { z } from "zod";
import { centsSchema, positiveCentsSchema } from "../domain/common";
import {
  lineKindSchema,
  lineOverrideSchema,
  lineSchema,
} from "../domain/lines";
import { budgetMonthRangeSchema, monthCloseSchema } from "../domain/months";
import { idSchema, isoDateSchema, monthKeySchema } from "../domain/primitives";
import { transactionSchema } from "../domain/transactions";

export const MONTH_STATUSES = ["open", "closed"] as const;
export const monthStatusSchema = z.enum(MONTH_STATUSES);
export type MonthStatus = z.infer<typeof monthStatusSchema>;

export const monthInfoSchema = z.object({
  month: monthKeySchema,
  range: budgetMonthRangeSchema,
  status: monthStatusSchema,
  /** The budget month that contains today. */
  current: z.boolean(),
  /** Net change after close (_Modifié après clôture : −12 €_); null if none. */
  lateChange: centsSchema.nullable(),
});
export type MonthInfo = z.infer<typeof monthInfoSchema>;

export const monthsListResponseSchema = z.object({
  months: z.array(monthInfoSchema),
});
export type MonthsListResponse = z.infer<typeof monthsListResponseSchema>;

/** engine `leftToSpend()` (docs/spec/02-concepts.md#left-to-spend-this-month-one-pool). */
export const leftToSpendSchema = z.object({
  expectedIncome: centsSchema,
  carriedIn: centsSchema,
  committed: centsSchema,
  spent: centsSchema,
  /**
   * The part of `spent` entered at setup step 6 (before-Pocket expenses −
   * refunds, on spending lines and hors plan): the breakdown's _Dont avant
   * Pocket_ row, shown only when it isn't 0.
   */
  beforePocketSpent: centsSchema,
  /** The first month only: the balances it started from, part of `leftToSpend`. */
  opening: centsSchema.optional(),
  /** What the month still has available. Never shown under _Reste à dépenser_: that is `forecast`. */
  leftToSpend: centsSchema,
  /** _Reste à dépenser_: leftToSpend − Σ max(0, planned − net spent) over the month's spending lines. */
  forecast: centsSchema,
  /** floor(max(0, forecast) ÷ daysLeft). */
  perDay: centsSchema,
  /** floor(max(0, forecast) × daysLeftInWeek ÷ daysLeft). */
  leftThisWeek: centsSchema,
  daysLeft: z.int().min(0),
  daysLeftInWeek: z.int().min(0),
});
export type LeftToSpend = z.infer<typeof leftToSpendSchema>;

/** engine `lineProgress()`: one spending line this month. */
export const lineProgressSchema = z.object({
  lineId: idSchema,
  /** The month the figures are for: Home shows a line in its account's own month. */
  month: monthKeySchema,
  /** Planned this month, rollover carry and overrides included. */
  planned: centsSchema,
  /** The rollover part of `planned` (Cadeaux: 30 € reportés de novembre). */
  carried: centsSchema,
  spent: centsSchema,
  /** max(0, spent − planned). */
  over: centsSchema,
  /**
   * _Sans date fixe_ only (`isUndated`), absent on any other line: whether its
   * purchase is made. Read what is left through `lineRoom`.
   */
  done: z.boolean().optional(),
  /** Weekly lines: this week, Monday to Sunday, across budget months. */
  week: z
    .object({
      start: isoDateSchema,
      end: isoDateSchema,
      planned: centsSchema,
      spent: centsSchema,
      over: centsSchema,
    })
    .nullable(),
});
export type LineProgress = z.infer<typeof lineProgressSchema>;

export const DUE_STATUSES = ["upcoming", "due", "settled", "skipped"] as const;
export const dueStatusSchema = z.enum(DUE_STATUSES);
export type DueStatus = z.infer<typeof dueStatusSchema>;

/** engine `dueItems()`: a dated line's occurrence this month. */
export const dueItemSchema = z.object({
  lineId: idSchema,
  kind: lineKindSchema,
  month: monthKeySchema,
  dueDate: isoDateSchema,
  planned: centsSchema,
  /** Settled: the real amount. */
  actual: centsSchema.nullable(),
  status: dueStatusSchema,
  automatic: z.boolean(),
  transactionId: idSchema.nullable(),
});
export type DueItem = z.infer<typeof dueItemSchema>;

export const unplannedSummarySchema = z.object({
  amount: centsSchema,
  count: z.int().min(0),
});
export type UnplannedSummary = z.infer<typeof unplannedSummarySchema>;

/**
 * Home's _Le point de la semaine_ banner (`bannerFor`'s `checkIn`): the week to
 * review and what was spent in it, while the banner is due.
 */
export const checkInBannerSchema = z.object({
  /** The week's Monday. */
  week: isoDateSchema,
  spent: centsSchema,
});
export type CheckInBanner = z.infer<typeof checkInBannerSchema>;

/** GET months/:month/summary: the Home bundle. */
export const monthSummarySchema = z.object({
  month: monthKeySchema,
  range: budgetMonthRangeSchema,
  status: monthStatusSchema,
  current: z.boolean(),
  today: isoDateSchema,
  figures: leftToSpendSchema,
  /** _Marge prévue_ from the plan alone (future months' hero). */
  plannedMargin: centsSchema,
  /** Spending lines in plan order. */
  lines: z.array(lineProgressSchema),
  /** Dated lines, by due date. */
  due: z.array(dueItemSchema),
  unplanned: unplannedSummarySchema,
  close: monthCloseSchema.nullable(),
  lateChange: centsSchema.nullable(),
  /** Home's check-in banner while it is due, on any month's summary (Phase 6). */
  checkIn: checkInBannerSchema.nullable().default(null),
});
export type MonthSummary = z.infer<typeof monthSummarySchema>;

/** _Valider_ a due item: logs it at `amount` (client id optional). */
export const dueValidateRequestSchema = z.object({
  lineId: idSchema,
  month: monthKeySchema,
  amount: positiveCentsSchema,
  accountId: idSchema,
  date: isoDateSchema,
  transactionId: idSchema.optional(),
  /**
   * A pot-paid bill (`paidFromPotId` on its line): the client id of the
   * `potRepay` this validate creates, as `transactionUpsertSchema`'s, so the
   * phone's optimistic copy names the same row (Outcome of wave 4a).
   */
  pendingTransferId: idSchema.optional(),
});
export type DueValidateRequest = z.infer<typeof dueValidateRequestSchema>;

export const dueValidateResponseSchema = z.object({
  transaction: transactionSchema,
});
export type DueValidateResponse = z.infer<typeof dueValidateResponseSchema>;

/** _Pas ce mois-ci_: an override to 0 for that month. */
export const dueSkipRequestSchema = z.object({
  lineId: idSchema,
  month: monthKeySchema,
});
export type DueSkipRequest = z.infer<typeof dueSkipRequestSchema>;

export const dueSkipResponseSchema = z.object({
  override: lineOverrideSchema,
  /** The month's override before the skip (null: none), so undo puts it back. */
  previous: centsSchema.nullable(),
});
export type DueSkipResponse = z.infer<typeof dueSkipResponseSchema>;

/** _Prendre sur une autre ligne_ (engine `moveMoney`). */
export const planMoveRequestSchema = z.object({
  /** The client's id for this move: the local store moves once per id (R2; the legacy route ignores it). */
  id: idSchema.optional(),
  month: monthKeySchema,
  fromLineId: idSchema,
  /** Null: a short month takes it (_Trouver 52,15 €_), which only lowers the source's plan. */
  toLineId: idSchema.nullable(),
  amount: positiveCentsSchema,
});
export type PlanMoveRequest = z.infer<typeof planMoveRequestSchema>;

/** A touched line's override before a move (amount null: it had none). */
export const previousOverrideSchema = z.object({
  lineId: idSchema,
  month: monthKeySchema,
  amount: centsSchema.nullable(),
});
export type PreviousOverride = z.infer<typeof previousOverrideSchema>;

export const planMoveResponseSchema = z.object({
  overrides: z.array(lineOverrideSchema),
  /** What undo puts back through `PUT`/`DELETE lines/:id/overrides/:month`. */
  previous: z.array(previousOverrideSchema),
});
export type PlanMoveResponse = z.infer<typeof planMoveResponseSchema>;

export const subscriptionsResponseSchema = z.object({
  lines: z.array(lineSchema),
  /** engine `subscriptionTotals()`. */
  monthly: centsSchema,
  yearly: centsSchema,
});
export type SubscriptionsResponse = z.infer<typeof subscriptionsResponseSchema>;
