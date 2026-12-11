// Automatic entries, materialized (design §5.3; the service `automatic.ts`,
// as `ensureAutomaticLogged`'s successor; Task L2). The store runs it at
// launch, on foreground and after each pull.
//
// - Months covered: from the later of the first budget month and the month
//   after the latest month with a close, reopened or not, through today's: a
//   month ever closed is never filled in.
// - Each `automaticToLog` entry is written `source: "automatic"`, dated on
//   its due date, at the planned amount, counting for its occurrence month,
//   on the line's default account or else the settings' one (none: not
//   logged). Savings lines log a transfer into their pot (none: not logged).
//   A bill with `paidFromPotId` is paid from that pot (`planBillFromPot`); an
//   empty, archived or gone pot covers nothing.
// - Deterministic: the entry is `idFor("transaction", [lineId, month])`, its
//   repay `idFor("pendingTransfer", ["potRepay", entryId])`, both stamped
//   with the zero clock and the due date as their timestamps, so two
//   devices' materializations are the same records and merge, and any real
//   edit or delete beats them.
// - A deleted entry is never logged again: the engine skips an occurrence
//   with any row on its line for the month, deleted ones included, and an
//   entry whose record exists in any state (a tombstone wiped of its data
//   too) is skipped.
import type { IsoDate, MonthKey } from "../domain/primitives";
import { addMonths, budgetMonthOf } from "../engine/calendar";
import { automaticToLog } from "../engine/month";
import { idFor } from "../local/ids";
import type { DataOf } from "../local/records";
import type { LocalState } from "../local/types";
import { ledgerMonthInput, ledgerRules } from "./late-changes";
import { ledgerWithWrites, planBillFromPot, rowWrite } from "./transactions";
import type { CommandContext, CommandHandlers, RecordWrite } from "./types";

/** The automatic entries due by `today` and not yet written, live or deleted: deterministic ids, zero clock. */
export function materializeAutomatic(
  state: LocalState,
  today: IsoDate,
): RecordWrite[] {
  const rules = ledgerRules(state);
  const first = rules[0]?.fromMonth;
  if (first === undefined) return [];
  const fallbackAccount = state.all("settings")[0]?.defaultAccountId ?? null;
  const lastClose = state
    .all("monthClose")
    .map((c) => c.month)
    .sort()
    .at(-1);
  // Month keys compare as strings: the later of the two.
  const reach = [first, lastClose ? addMonths(lastClose, 1) : first]
    .sort()
    .at(-1) as MonthKey;
  const current = budgetMonthOf(today, rules);

  const writes: RecordWrite[] = [];
  let now = state;
  for (let month = reach; month <= current; month = addMonths(month, 1)) {
    for (const entry of automaticToLog(ledgerMonthInput(now, month), today)) {
      const accountId = entry.accountId ?? fallbackAccount;
      if (accountId === null || now.get("account", accountId) === null) {
        continue;
      }
      if (entry.type === "transfer" && entry.toAccountId === null) continue;
      const id = idFor("transaction", [entry.lineId, entry.occurrenceMonth]);
      if (now.record("transaction", id) !== null) continue;
      const at = `${entry.date}T00:00:00.000Z`;
      // Timestamps and ids fixed by the entry: the same record on every device.
      const ctx: CommandContext = {
        today,
        now: at,
        deviceId: id,
        newId: () => idFor("pendingTransfer", ["potRepay", id]),
      };
      const payment = planBillFromPot(
        now,
        id,
        {
          amount: entry.amount,
          accountId,
          paidFromPotId: entry.type === "expense" ? entry.paidFromPotId : null,
          month: entry.occurrenceMonth,
          repayId: idFor("pendingTransfer", ["potRepay", id]),
        },
        ctx,
      );
      const row: DataOf<"transaction"> = {
        id,
        createdAt: at,
        updatedAt: at,
        type: entry.type,
        amount: entry.amount,
        date: entry.date,
        countsFor: entry.occurrenceMonth,
        accountId,
        potId: null,
        toAccountId: entry.toAccountId,
        toPotId: entry.toPotId,
        lineId: entry.lineId,
        description: null,
        name: null,
        emoji: null,
        paidFromPotId: payment.paidFromPotId,
        tags: [],
        beforePocket: false,
        source: "automatic",
        occurrenceMonth: entry.occurrenceMonth,
        deletedAt: null,
        clientOpId: null,
      };
      const these = [rowWrite("transaction", row), ...payment.writes].map(
        (w) => ({ ...w, zeroClock: true as const }),
      );
      writes.push(...these);
      now = ledgerWithWrites(now, these, ctx);
    }
  }
  return writes;
}

export const automaticCommands: CommandHandlers<"automatic.materialize"> = {
  "automatic.materialize": (state, _command, ctx) => {
    const writes = materializeAutomatic(state, ctx.today);
    return {
      writes,
      result: { logged: writes.filter((w) => w.kind === "transaction").length },
      notes: [],
    };
  },
};
