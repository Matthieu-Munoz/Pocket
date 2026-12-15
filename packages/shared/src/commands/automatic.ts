// Automatic entries, materialized (design §5.3; the service `automatic.ts`,
// as `ensureAutomaticLogged`'s successor; Task L2). The store runs it at
// launch, on foreground and after each pull.
//
// - Months covered: from the later of the first budget month and the month
//   after the latest month with a close, reopened or not, through the latest
//   month today is in, the budget's or an active account's own: a month ever
//   closed is never filled in.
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
// - On an account with its own month, a payment is known by its due date (the
//   entry's `createdAt`), not only by its month: a change of day can give an
//   entry's month another payment (`placeAgain`), logged then under
//   `idFor("transaction", [lineId, month, dueDate])`; and one already logged,
//   in whatever month it counts, is never logged again.
import {
  type Id,
  type IsoDate,
  type MonthKey,
  monthOf,
} from "../domain/primitives";
import { accountRules, lineRules } from "../engine/account-months";
import { addMonths, budgetMonthOf } from "../engine/calendar";
import { automaticToLog } from "../engine/month";
import type { AutomaticEntry } from "../engine/types";
import { idFor } from "../local/ids";
import type { DataOf } from "../local/records";
import type { LocalState } from "../local/types";
import { ledgerMonthInput, ledgerRules } from "./late-changes";
import { ledgerWithWrites, planBillFromPot, rowWrite } from "./transactions";
import type { CommandContext, CommandHandlers, RecordWrite } from "./types";

/**
 * The id a due entry is written under; null when its payment is logged
 * already, live or deleted. On the budget's own month the line and the month
 * are the payment.
 */
function entryIdOf(
  state: LocalState,
  entry: AutomaticEntry,
  ownMonth: boolean,
): Id | null {
  const key = [entry.lineId, entry.occurrenceMonth];
  const id = idFor("transaction", key);
  const stored = state.record("transaction", id);
  if (!ownMonth) return stored === null ? id : null;
  const logged = state
    .records("transaction")
    .some(
      ({ data }) =>
        data?.source === "automatic" &&
        data.lineId === entry.lineId &&
        dueOnOf(data) === entry.date,
    );
  if (logged) return null;
  if (stored === null) return id;
  // Wiped, or the same payment under a day changed since: not again.
  if (!stored.data || sameMonth(dueOnOf(stored.data), entry.date)) return null;
  const other = idFor("transaction", [...key, entry.date]);
  return state.record("transaction", other) === null ? other : null;
}

/** The day an automatic entry was due: the day it is stamped with. */
const dueOnOf = (row: { createdAt: string }) =>
  row.createdAt.slice(0, 10) as IsoDate;

const sameMonth = (a: IsoDate, b: IsoDate) => monthOf(a) === monthOf(b);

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
  const accounts = state.all("account");
  const current = [
    rules,
    ...accounts
      .filter((a) => a.archivedAt === null)
      .map((a) => accountRules(a, rules)),
  ]
    .map((r) => budgetMonthOf(today, r))
    .sort()
    .at(-1) as MonthKey;

  const writes: RecordWrite[] = [];
  let now = state;
  for (let month = reach; month <= current; month = addMonths(month, 1)) {
    for (const entry of automaticToLog(ledgerMonthInput(now, month), today)) {
      const accountId = entry.accountId ?? fallbackAccount;
      if (accountId === null || now.get("account", accountId) === null) {
        continue;
      }
      if (entry.type === "transfer" && entry.toAccountId === null) continue;
      const line = now.get("line", entry.lineId);
      const ownMonth =
        line !== null && lineRules(line, { rules, accounts }) !== rules;
      const id = entryIdOf(now, entry, ownMonth);
      if (id === null) continue;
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
