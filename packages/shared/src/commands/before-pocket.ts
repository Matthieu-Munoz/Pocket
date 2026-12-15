// Setup step 6, before Pocket (the service `before-pocket.ts`, as
// `beforePocket.set`; Task L2): what already happened this month.
//
// Each checked line and each day-to-day amount becomes a transaction with
// `beforePocket: true`, `source: "manual"`, dated today, counting for the
// current budget month, on `settings.defaultAccountId` (balances ignore
// before-Pocket entries). Income lines give `income`, every other line
// `expense`; `spent` without a line is hors plan. Running it again
// replaces the month's previous before-Pocket entries, the ones deleted by
// hand included: they are purged (a tombstone with no data, `purge`), gone
// as with the legacy hard delete, so their lines are no longer handled and
// no screen or export shows them. One deleted by hand and not replaced stays
// a soft delete, as in the legacy store: its line stays handled. One command
// at a time on a device, so two runs never leave both sets.
import type { Id } from "../domain/primitives";
import { countedMonthOf } from "../engine/account-months";
import { budgetMonthOf } from "../engine/calendar";
import type { DataOf } from "../local/records";
import { ledgerCalendar } from "./late-changes";
import {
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

      // Every before-Pocket row of the month, live or deleted by hand,
      // purged: the legacy hard delete.
      const calendar = ledgerCalendar(state, rules);
      const replaced: RecordWrite[] = state
        .records("transaction")
        .flatMap((r) => {
          const t = r.data;
          return t?.beforePocket && countedMonthOf(t, calendar) === month
            ? [{ kind: "transaction", id: r.id, data: null, purge: true }]
            : [];
        });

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
