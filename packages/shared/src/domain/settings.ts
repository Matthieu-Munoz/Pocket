// Settings and the month start rules (roadmap §2.2: `settings`, `month_start_rules`;
// docs/spec/02-concepts.md#settings-v1).
import { z } from "zod";
import type { MonthStartRule } from "../engine/calendar";
import { rowFields, timeOfDaySchema, timestampSchema } from "./common";
import { firstMonthStartSchema, paidOccurrenceSchema } from "./months";
import { idSchema, isoWeekdaySchema, ruleMonthSchema } from "./primitives";

/**
 * From `fromMonth` on, budget months start on `startDay`. The type is
 * `MonthStartRule` from `engine/calendar`; this is its schema.
 */
export const monthStartRuleSchema = z.object({
  fromMonth: ruleMonthSchema,
  startDay: z.int().min(1).max(31),
  /**
   * What the budget's first month starts from, on its first rule only. Its
   * own record (`firstMonth`), attached when the rules are read: never on a
   * stored rule.
   */
  start: firstMonthStartSchema.optional(),
  /**
   * With a start: the payments its opening holds, by the month their row
   * counts for now (`withPaid`). Worked out from the rows each time the rules
   * are read: never stored nor exported.
   */
  paid: z.array(paidOccurrenceSchema).optional(),
});
// The schema and the calendar's type must stay the same shape.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
const _ruleShape: Same<
  z.infer<typeof monthStartRuleSchema>,
  MonthStartRule
> = true;
void _ruleShape;

/** A stored rule row (`month_start_rules`). */
export const monthStartRuleRowSchema = monthStartRuleSchema
  .omit({ start: true, paid: true })
  .extend(rowFields);
export type MonthStartRuleRow = z.infer<typeof monthStartRuleRowSchema>;

export const remindersSchema = z.object({
  dailyEnabled: z.boolean(),
  dailyTime: timeOfDaySchema,
  weeklyEnabled: z.boolean(),
  weeklyDay: isoWeekdaySchema,
  weeklyTime: timeOfDaySchema,
  closeEnabled: z.boolean(),
});
export type Reminders = z.infer<typeof remindersSchema>;

export const DEFAULT_REMINDERS: Reminders = {
  dailyEnabled: true,
  dailyTime: "20:30",
  weeklyEnabled: true,
  weeklyDay: 7,
  weeklyTime: "19:00",
  closeEnabled: true,
};

/** Setup steps, in order (routes `/setup/[step]`, docs/design/screens/setup.md). */
export const SETUP_STEPS = [
  "start-day",
  "accounts",
  "pots",
  "groups",
  "lines",
  "already",
] as const;
export const setupStepSchema = z.enum(SETUP_STEPS);
export type SetupStep = z.infer<typeof setupStepSchema>;

/** The singleton settings row. */
export const settingsSchema = z.object({
  ...rowFields,
  defaultAccountId: idSchema.nullable(),
  reminders: remindersSchema,
  /** The first unfinished setup step; null once setup is done (or before it starts). */
  setupStep: setupStepSchema.nullable(),
  setupDoneAt: timestampSchema.nullable(),
});
export type Settings = z.infer<typeof settingsSchema>;

export const settingsPatchSchema = z.object({
  defaultAccountId: idSchema.optional(),
  reminders: remindersSchema.partial().optional(),
});
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;
