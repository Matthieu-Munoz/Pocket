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
// - Two devices can still log one payment under two ids, when one opens
//   before it has pulled the other's change of day. The ids don't merge, so
//   the command settles them first (`settleEntries`), with real clocks: the
//   relay never replaces a record by one of the same clock.
import type { Line } from "../domain/lines";
import {
  type Id,
  type IsoDate,
  type MonthKey,
  monthOf,
} from "../domain/primitives";
import {
  accountRules,
  countedMonthOf,
  lineRules,
  type RowContext,
} from "../engine/account-months";
import {
  addMonths,
  budgetMonthOf,
  type MonthStartRule,
} from "../engine/calendar";
import { automaticToLog } from "../engine/month";
import { dueDate, plannedIn } from "../engine/schedule";
import type { AutomaticEntry } from "../engine/types";
import { idFor } from "../local/ids";
import type { DataOf } from "../local/records";
import type { LocalState } from "../local/types";
import { entryDueOf, repayWrites } from "./account-month";
import {
  closedMonthsOf,
  ledgerCalendar,
  ledgerMonthInput,
  ledgerRules,
  transactionRowOf,
} from "./late-changes";
import {
  LedgerWrites,
  ledgerOutcome,
  ledgerWithWrites,
  planBillFromPot,
  rowWrite,
  setTransactionDeletedIn,
  transactionOf,
  upsertTransactionIn,
} from "./transactions";
import type { CommandContext, CommandHandlers, RecordWrite } from "./types";

type TxRow = DataOf<"transaction">;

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

/** The day an automatic entry was due; its date for one logged by the server. */
const dueOnOf = (row: TxRow) => entryDueOf(row) ?? row.date;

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

// ---- entries of a device that hadn't seen a change of day ----

/** The month that plans the line on `date`; null when none does. */
function monthPlanning(
  line: Line,
  date: IsoDate,
  first: MonthKey,
  ctx: RowContext,
): MonthKey | null {
  const month = monthOf(date);
  return (
    [month, addMonths(month, -1)].find(
      (m) =>
        m >= first && plannedIn(line, m, ctx) && dueDate(line, m, ctx) === date,
    ) ?? null
  );
}

/** A payment's entries, and the month that plans it (null: none does). */
type Payment = { rows: TxRow[]; month: MonthKey | null };

/**
 * The automatic entries by payment: a line and the day it was due. On a line
 * with its own month, a monthly one is due once a calendar month: a start day
 * of 29 to 31 can plan the rent of 28 February on the 27th, the same rent.
 * Two there that their own months both plan are two payments (the budget's
 * own change keeps both).
 */
function paymentsOf(
  state: LocalState,
  first: MonthKey,
  ctx: RowContext,
): Payment[] {
  const groups = new Map<string, { line: Line; rows: TxRow[]; own: boolean }>();
  for (const record of state.records("transaction")) {
    const row = transactionRowOf(record);
    const due = row && entryDueOf(row);
    const line = row?.lineId ? state.get("line", row.lineId) : null;
    if (!row || !due || !line) continue;
    const own = lineRules(line, ctx) !== ctx.rules;
    const byMonth = own && line.frequency === "monthly";
    const key = `${line.id}:${byMonth ? monthOf(due) : due}`;
    const group = groups.get(key);
    if (group) group.rows.push(row);
    else groups.set(key, { line, rows: [row], own });
  }
  return [...groups.values()].flatMap(({ line, rows, own }) => {
    if (rows.every((r) => r.deletedAt !== null)) return [];
    if (rows.length === 1 && !own) return [];
    const planned = rows.map((r) =>
      monthPlanning(line, dueOnOf(r), first, ctx),
    );
    const inPlace = rows.filter(
      (r, i) => planned[i] !== null && planned[i] === countedMonthOf(r, ctx),
    );
    if (new Set(inPlace.map(dueOnOf)).size > 1) return [];
    const month = planned.find((m) => m !== null) ?? null;
    return [{ rows, month }];
  });
}

/**
 * One entry for one payment, in the month that plans it.
 *
 * - Two or more: one stays, the same on every device (`betterEntry`), and
 *   takes what the person last wrote on any of them, a deletion included, as
 *   if they had been one record. The others go, off their line: their month
 *   is free for its own payment, and nothing reads them as deleted by hand.
 * - Alone, as it was logged, in a month that doesn't plan it: it moves to the
 *   one that does, as `placeAgain` would have moved it. Both months open.
 */
export function settleEntries(
  state: LocalState,
  rules: MonthStartRule[],
  ctx: CommandContext,
): RecordWrite[] {
  const first = rules[0]?.fromMonth;
  if (first === undefined) return [];
  const calendar = ledgerCalendar(state, rules);
  const closed = new Set(closedMonthsOf(state));
  const writes = new LedgerWrites();
  let now = state;
  for (const { rows, month } of paymentsOf(state, first, calendar)) {
    const row = rows[0] as TxRow;
    let these: RecordWrite[];
    if (rows.length > 1) {
      const out = ledgerOutcome(() => ({
        writes: mergeEntries(now, rows, month, calendar, ctx),
        result: null,
        notes: [],
      }));
      // Refused (a pot gone since): both stay, for the person to see.
      if ("error" in out) continue;
      these = out.writes;
    } else {
      // Changed since it was logged: its month may be the person's.
      if (row.updatedAt !== row.createdAt) continue;
      const counted = countedMonthOf(row, calendar);
      if (month === null || month === counted) continue;
      if (closed.has(month) || closed.has(counted)) continue;
      these = [
        rowWrite("transaction", {
          ...row,
          countsFor: month,
          updatedAt: ctx.now,
        }),
        ...repayWrites(now, row, month, ctx),
      ];
    }
    writes.put(...these);
    now = ledgerWithWrites(now, these, ctx);
  }
  return writes.list();
}

/** Which of a payment's entries stays: counting for its month, then logged for it, then the lower id. */
const betterEntry =
  (month: MonthKey | null, ctx: RowContext) =>
  (a: TxRow, b: TxRow): number => {
    const rank = (r: TxRow) =>
      (countedMonthOf(r, ctx) === month ? 0 : 2) +
      (r.occurrenceMonth === month ? 0 : 1);
    return rank(a) - rank(b) || (a.id < b.id ? -1 : 1);
  };

function mergeEntries(
  state: LocalState,
  rows: TxRow[],
  month: MonthKey | null,
  calendar: RowContext,
  ctx: CommandContext,
): RecordWrite[] {
  const [kept, ...others] = [...rows].sort(betterEntry(month, calendar)) as [
    TxRow,
    ...TxRow[],
  ];
  // Never changed, an entry is as old as its due date.
  const latest = others.reduce(
    (a, b) => (b.updatedAt > a.updatedAt ? b : a),
    kept,
  );
  const writes = new LedgerWrites();
  let now = state;
  const put = (these: RecordWrite[]) => {
    writes.put(...these);
    now = ledgerWithWrites(now, these, ctx);
  };
  for (const other of others) {
    const gone = setTransactionDeletedIn(now, other.id, true, ctx);
    put([
      ...gone.writes.list(),
      rowWrite("transaction", { ...gone.row, lineId: null }),
    ]);
  }
  if (latest === kept) return writes.list();
  if (latest.deletedAt !== null) {
    put(setTransactionDeletedIn(now, kept.id, true, ctx).writes.list());
    return writes.list();
  }
  const last = transactionOf(state, latest);
  const { writes: merged } = upsertTransactionIn(
    now,
    kept.id,
    {
      type: last.type,
      amount: last.amount,
      date: last.date,
      countsFor: countedMonthOf(kept, calendar),
      accountId: last.accountId,
      potId: last.potId,
      toAccountId: last.toAccountId,
      toPotId: last.toPotId,
      lineId: last.lineId,
      description: last.description,
      name: last.name,
      emoji: last.emoji,
      paidFromPotId: last.paidFromPotId,
      tags: last.tags,
    },
    ctx,
  );
  put(merged.list());
  return writes.list();
}

export const automaticCommands: CommandHandlers<"automatic.materialize"> = {
  "automatic.materialize": (state, _command, ctx) => {
    const rules = ledgerRules(state);
    const settled = settleEntries(state, rules, ctx);
    let now = ledgerWithWrites(state, settled, ctx);
    const logged = materializeAutomatic(now, ctx.today);
    // On the budget's month an entry is known by its month alone: one another
    // device logged on the account's old month shows once this one is logged.
    now = ledgerWithWrites(now, logged, ctx);
    const again = logged.length > 0 ? settleEntries(now, rules, ctx) : [];
    return {
      writes: [...settled, ...logged, ...again],
      result: { logged: logged.filter((w) => w.kind === "transaction").length },
      notes: [],
    };
  },
};
