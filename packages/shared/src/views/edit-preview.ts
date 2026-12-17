import { runCommand } from "../commands/run";
import { ledgerWithWrites } from "../commands/transactions";
import type { CommandContext } from "../commands/types";
import type { IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction, TransactionUpsert } from "../domain/transactions";
import { budgetMonthOf } from "../engine/calendar";
import { leftToSpend, lineProgress } from "../engine/month";
import type { Cents } from "../format/money";
import { idFor } from "../local/ids";
import type { LocalState } from "../local/types";
import { monthInputWithRules } from "./month-input";
import { inReadScope } from "./read-scope";
import { rulesOf } from "./support";

export type ActivityEditPreview = {
  previous: Cents;
  forecast: Cents;
  month: MonthKey;
  line: { remaining: Cents; planned: Cents } | null;
};

/** Project the real write onto an in-memory copy. The form always quotes
 * today's Home figure, but the selected line belongs to the edited month.
 * A closed month's change flows through the normal late-change carry. */
export function activityEditPreview(
  state: LocalState,
  today: IsoDate,
  transaction: Transaction,
  body: TransactionUpsert,
): ActivityEditPreview | null {
  let seq = 0;
  const ctx: CommandContext = {
    today,
    now: `${today}T12:00:00.000Z`,
    deviceId: idFor("device", ["preview"]),
    newId: () =>
      idFor("transaction", ["preview", transaction.id, String(seq++)]),
  };
  const out = runCommand(
    state,
    {
      type: "transaction.activity",
      transaction,
      action: { kind: "edit", body },
    },
    ctx,
  );
  if ("error" in out) return null;
  const { countsFor: month, lineId } = out.result.transaction;
  if (!month) return null;
  const rules = rulesOf(state);
  const current = budgetMonthOf(today, rules);
  const previous = inReadScope(
    state,
    () =>
      leftToSpend(monthInputWithRules(state, rules, current), today).forecast,
  );
  const after = ledgerWithWrites(state, out.writes, ctx);
  return inReadScope(after, () => {
    const input = monthInputWithRules(after, rules, current);
    const line = lineId
      ? lineProgress(
          month === current ? input : monthInputWithRules(after, rules, month),
          today,
        ).find((row) => row.lineId === lineId)
      : null;
    return {
      previous,
      forecast: leftToSpend(input, today).forecast,
      month,
      line: line
        ? { remaining: line.planned - line.spent, planned: line.planned }
        : null,
    };
  });
}
