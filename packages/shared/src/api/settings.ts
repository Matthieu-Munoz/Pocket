// GET/PATCH settings, POST settings/start-day (roadmap §2.4).
import { z } from "zod";
import { monthStartRuleSchema, settingsSchema } from "../domain/settings";

export const settingsResponseSchema = z.object({
  settings: settingsSchema,
  /** Every month start rule, oldest first. */
  rules: z.array(monthStartRuleSchema),
});
export type SettingsResponse = z.infer<typeof settingsResponseSchema>;

/** Takes effect from the month after next (engine `changeStartDay`). */
export const startDayRequestSchema = z.object({
  startDay: z.int().min(1).max(31),
});
export type StartDayRequest = z.infer<typeof startDayRequestSchema>;

export const startDayResponseSchema = z.object({
  rules: z.array(monthStartRuleSchema),
});
export type StartDayResponse = z.infer<typeof startDayResponseSchema>;
