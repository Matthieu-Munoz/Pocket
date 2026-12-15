// GET ahead and GET ahead/year (roadmap §2.4; engine projection.ts;
// docs/design/screens/ahead.md, docs/spec/02-concepts.md#coming-months).
import { z } from "zod";
import { centsSchema } from "../domain/common";
import { budgetMonthRangeSchema } from "../domain/months";
import { idSchema, monthKeySchema } from "../domain/primitives";
import { queryIntSchema } from "./query";

export const aheadQuerySchema = z.object({
  /** Default: the month after the current one. */
  from: monthKeySchema.optional(),
  /** Default 12. */
  count: queryIntSchema.optional(),
});
export type AheadQuery = z.input<typeof aheadQuerySchema>;

/** engine `comingMonths()`: one future month from the plan alone. */
export const comingMonthSchema = z.object({
  month: monthKeySchema,
  range: budgetMonthRangeSchema,
  income: centsSchema,
  /** Bills except those paid from a pot. */
  bills: centsSchema,
  savings: centsSchema,
  spending: centsSchema,
  /** The first month only: the balances it starts from, part of `margin`. */
  opening: centsSchema.optional(),
  /** income − bills − savings − spending. */
  margin: centsSchema,
  /** Pot balances at the end of the month. */
  pots: z.array(z.object({ potId: idSchema, balance: centsSchema })),
  /** Loan remaining at the end of the month. */
  loans: z.array(z.object({ accountId: idSchema, remaining: centsSchema })),
});
export type ComingMonth = z.infer<typeof comingMonthSchema>;

/**
 * Chips on coming months: potTarget (_Voyage atteint 3 000 €_), loanEnd
 * (_Prêt étudiant terminé_), potPaysBill (_Assurance auto payée par la
 * provision_), potShort (the pot doesn't cover its bill), overPlanned (_Le plan
 * dépasse les revenus de 120 €._).
 */
export const MILESTONE_KINDS = [
  "potTarget",
  "loanEnd",
  "potPaysBill",
  "potShort",
  "overPlanned",
] as const;
export const milestoneKindSchema = z.enum(MILESTONE_KINDS);
export type MilestoneKind = z.infer<typeof milestoneKindSchema>;

export const milestoneSchema = z.object({
  month: monthKeySchema,
  kind: milestoneKindSchema,
  potId: idSchema.nullable(),
  accountId: idSchema.nullable(),
  lineId: idSchema.nullable(),
  amount: centsSchema.nullable(),
});
export type Milestone = z.infer<typeof milestoneSchema>;

export const aheadResponseSchema = z.object({
  months: z.array(comingMonthSchema),
  milestones: z.array(milestoneSchema),
});
export type AheadResponse = z.infer<typeof aheadResponseSchema>;

export const aheadYearQuerySchema = z.object({
  year: queryIntSchema.optional(),
});
export type AheadYearQuery = z.input<typeof aheadYearQuerySchema>;

/** toClose: a past month not closed yet (_à clôturer_). */
export const YEAR_COLUMN_STATUSES = [
  "closed",
  "current",
  "future",
  "toClose",
] as const;

export const yearGridColumnSchema = z.object({
  month: monthKeySchema,
  status: z.enum(YEAR_COLUMN_STATUSES),
  lateChange: centsSchema.nullable(),
  /** _Fin du mois_: closed → snapshot leftover; current → left to spend now; future → null. */
  endOfMonthActual: centsSchema.nullable(),
  /** The planned margin. */
  endOfMonthPlanned: centsSchema,
});
export type YearGridColumn = z.infer<typeof yearGridColumnSchema>;

export const YEAR_GRID_ROW_KINDS = ["group", "line", "unplanned"] as const;

/** engine `yearGrid()`: one row, cells in month order. */
export const yearGridRowSchema = z.object({
  kind: z.enum(YEAR_GRID_ROW_KINDS),
  groupId: idSchema.nullable(),
  lineId: idSchema.nullable(),
  cells: z.array(
    z.object({
      month: monthKeySchema,
      planned: centsSchema.nullable(),
      actual: centsSchema.nullable(),
    }),
  ),
});
export type YearGridRow = z.infer<typeof yearGridRowSchema>;

export const aheadYearResponseSchema = z.object({
  year: z.int(),
  columns: z.array(yearGridColumnSchema),
  rows: z.array(yearGridRowSchema),
});
export type AheadYearResponse = z.infer<typeof aheadYearResponseSchema>;
