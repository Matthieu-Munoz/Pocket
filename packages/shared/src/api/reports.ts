// GET reports/monthly and GET reports/groups (roadmap §2.4; engine reports.ts;
// docs/design/screens/reports.md).
import { z } from "zod";
import { centsSchema } from "../domain/common";
import { idSchema, monthKeySchema } from "../domain/primitives";

export const reportsMonthlyQuerySchema = z.object({
  from: monthKeySchema.optional(),
  to: monthKeySchema.optional(),
});
export type ReportsMonthlyQuery = z.input<typeof reportsMonthlyQuerySchema>;

/** engine `monthlyTotals()`: Entrées, Dépenses, Épargné, Reste du mois. */
export const monthlyTotalSchema = z.object({
  month: monthKeySchema,
  income: centsSchema,
  /** Bills + spending + hors plan (closed months: snapshot + late changes). */
  spending: centsSchema,
  /** Savings lines + leftovers sent to a pot. */
  saved: centsSchema,
  /** Closed months: the snapshot leftover; null otherwise. */
  leftover: centsSchema.nullable(),
  lateChange: centsSchema.nullable(),
  current: z.boolean(),
});
export type MonthlyTotal = z.infer<typeof monthlyTotalSchema>;

export const reportsMonthlyResponseSchema = z.object({
  months: z.array(monthlyTotalSchema),
});
export type ReportsMonthlyResponse = z.infer<
  typeof reportsMonthlyResponseSchema
>;

export const reportsGroupsQuerySchema = z.object({
  month: monthKeySchema.optional(),
});
export type ReportsGroupsQuery = z.input<typeof reportsGroupsQuerySchema>;

/** engine `spendingByGroup()`, with the plan beside it. */
export const groupSpendingSchema = z.object({
  groupId: idSchema,
  amount: centsSchema,
  planned: centsSchema,
});
export type GroupSpending = z.infer<typeof groupSpendingSchema>;

export const reportsGroupsResponseSchema = z.object({
  month: monthKeySchema,
  groups: z.array(groupSpendingSchema),
  unplanned: centsSchema,
});
export type ReportsGroupsResponse = z.infer<typeof reportsGroupsResponseSchema>;
