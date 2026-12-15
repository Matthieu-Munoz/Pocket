// The month's start day (the service `settings.ts`, setStartDay), on the
// local state: one record per rule, `idFor("monthStartRule", [fromMonth])`,
// so two devices making the same rule make one record.

import { monthOf } from "../domain/primitives";
import {
  addMonths,
  budgetMonthOf,
  changeStartDay,
  type MonthStartRule,
} from "../engine/calendar";
import { idFor } from "../local/ids";
import { created, done, ensureSettings, ruleRows } from "../views/support";
import { withStart } from "./late-changes";
import { settingsWrite } from "./settings";
import type { CommandHandlers, RecordWrite } from "./types";

/**
 * The rules without one that repeats the day of the rule before it (a change
 * back to the current day before it applies): the first rule always stays.
 */
function withoutRepeats(rules: MonthStartRule[]): MonthStartRule[] {
  return rules.filter(
    (rule, i) => i === 0 || rules[i - 1]?.startDay !== rule.startDay,
  );
}

export const startDayCommands: CommandHandlers<"settings.startDay"> = {
  /**
   * During setup, replaces every rule with one starting at the budget month
   * `today` falls in under the new day (step 1 can be redone). After setup,
   * the change takes effect from the month after next (`changeStartDay`).
   */
  "settings.startDay": (state, { body: { startDay: day } }, ctx) => {
    const { settings, isNew } = ensureSettings(state, ctx);
    const stored = ruleRows(state);
    const inSetup = settings.setupDoneAt === null || stored.length === 0;
    const rules: MonthStartRule[] = inSetup
      ? [
          {
            fromMonth: budgetMonthOf(ctx.today, [
              { fromMonth: addMonths(monthOf(ctx.today), -1), startDay: day },
            ]),
            startDay: day,
          },
        ]
      : withoutRepeats(
          changeStartDay(
            stored.map((r) => ({
              fromMonth: r.fromMonth,
              startDay: r.startDay,
            })),
            ctx.today,
            day,
          ),
        );

    const keep = new Set<string>(rules.map((r) => r.fromMonth));
    const writes: RecordWrite[] = [];
    if (isNew) writes.push(settingsWrite(settings));
    for (const row of stored) {
      if (!keep.has(row.fromMonth)) {
        writes.push({ kind: "monthStartRule", id: row.id, data: null });
      }
    }
    for (const rule of rules) {
      const row = stored.find((r) => r.fromMonth === rule.fromMonth);
      if (row?.startDay === rule.startDay) continue;
      writes.push({
        kind: "monthStartRule",
        // A stored rule keeps its id (an imported one may have a legacy id).
        id: row?.id ?? idFor("monthStartRule", [rule.fromMonth]),
        data: row
          ? { ...row, startDay: rule.startDay, updatedAt: ctx.now }
          : {
              id: idFor("monthStartRule", [rule.fromMonth]),
              ...created(ctx),
              ...rule,
            },
      });
    }
    return done(writes, { rules: withStart(state, rules) });
  },
};
