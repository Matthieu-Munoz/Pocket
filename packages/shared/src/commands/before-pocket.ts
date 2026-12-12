// Setup step 6, before Pocket (the service `before-pocket.ts`, as
// `beforePocket.set`; Task L2): what already happened this month.
//
// Each checked line and each day-to-day amount becomes a transaction with
// `beforePocket: true`, `source: "manual"`, dated today, counting for the
// current budget month, on `settings.defaultAccountId` (balances ignore
// before-Pocket entries). Income lines give `income`, every other line
// `expense`; `spent` without a line is hors plan. Running it again
// replaces the month's previous before-Pocket entries: they are tombstoned,
// and the engine never reads a tombstoned before-Pocket row
// (`ledgerTransactions`), so they are gone as with the legacy hard delete,
// their lines no longer handled. The month's already deleted ones read the
// same and are left as they are. One command at a time on a device, so two
// runs never leave both sets.
import type { Id } from "../domain/primitives";
import { budgetMonthOf } from "../engine/calendar";
import type { DataOf } from "../local/records";
import {
  countedMonthOf,
  ledgerOutcome,
  ledgerRequireRules,
  ledgerRefuse as refuse,
  rowWrite,
} from "./transactions";
import type { CommandHandlers, RecordWrite } from "./types";

export const beforePocketCommands: CommandHandlers<"beforePocket.set"> = {
  "beforePocket.set": (state, { body }, ctx) =>
    ledgerOutcome(() => {
      const rules = ledgerRequireRules(state);
      const defaultAccountId =
        state.all("settings")[0]?.defaultAccountId ?? null;
      // Setup's account step sets it; without one there is nowhere to put them.
      if (defaultAccountId === null) throw refuse.notFound();
      const month = budgetMonthOf(ctx.today, rules);

      const kinds = new Map<Id, string>();
      for (const e of [...body.lines, ...body.spent]) {
        if (e.lineId === null) continue;
        const line = state.get("line", e.lineId);
        if (!line) throw refuse.notFound();
        kinds.set(line.id, line.kind);
      }

      const replaced: RecordWrite[] = state
        .all("transaction")
        .filter((t) => t.beforePocket && countedMonthOf(t, rules) === month)
        .map((t) => ({ kind: "transaction", id: t.id, data: null }));

      const entries = [
        ...body.lines.map((e) => ({
          lineId: e.lineId as Id | null,
          amount: e.amount,
          type:
            kinds.get(e.lineId) === "income"
              ? ("income" as const)
              : ("expense" as const),
        })),
        ...body.spent.map((e) => ({
          lineId: e.lineId,
          amount: e.amount,
          type: "expense" as const,
        })),
      ];
      const rows: DataOf<"transaction">[] = entries.map((e) => ({
        id: ctx.newId(),
        createdAt: ctx.now,
        updatedAt: ctx.now,
        ...e,
        date: ctx.today,
        countsFor: month,
        accountId: defaultAccountId,
        potId: null,
        toAccountId: null,
        toPotId: null,
        description: null,
        name: null,
        emoji: null,
        paidFromPotId: null,
        tags: [],
        beforePocket: true,
        source: "manual",
        occurrenceMonth: null,
        deletedAt: null,
        clientOpId: null,
      }));
      return {
        writes: [...replaced, ...rows.map((r) => rowWrite("transaction", r))],
        result: { transactions: rows.map((r) => ({ ...r, tags: [] })) },
        notes: [],
      };
    }),
};
