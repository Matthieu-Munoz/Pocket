// Automatic entries, materialized (design §5.3; the service `automatic.ts`,
// as `ensureAutomaticLogged`'s successor; Task L2). The store runs it at
// launch, on foreground and after each pull.
//
// - Nothing is logged until setup is done (`settings.setupDoneAt`). Its last
//   step asks which lines are still to come and what the accounts hold: an
//   entry logged before it would leave the list and move the balance shown.
//   No settings (a pull cut short) reads the same.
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
// - Once an account has its own month, a payment is known by its due date (the
//   entry's `createdAt`), not only by its month: a change of day can give an
//   entry's month another payment (`placeAgain`), logged then under
//   `idFor("transaction", [lineId, month, dueDate])`; and one already logged,
//   in whatever month it counts, is never logged again.
// - Two devices can still log one payment under two ids, when one opens
//   before it has pulled the other's change of day. The ids don't merge, so
//   the command settles them first (`settleEntries`), with real clocks: the
//   relay never replaces a record by one of the same clock.
// - Losing a payment the person made is worse than leaving it twice. A line
//   edited since (its due day above all) no longer says what its older
//   entries paid: those stay exactly as they are (`paymentOfEntry`), and no
//   earlier day is logged beside them (`entryIdOf`).
import type { Line } from "../domain/lines";
import {
  type Id,
  type IsoDate,
  lastDayOfMonth,
  type MonthKey,
  makeIsoDate,
  monthNumber,
  monthOf,
  parseMonthKey,
} from "../domain/primitives";
import {
  accountRules,
  countedMonthOf,
  lineRules,
  ownMonthAccounts,
  type RowContext,
} from "../engine/account-months";
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import { withoutStart } from "../engine/first-month";
import { automaticToLog, loanCoversPayment } from "../engine/month";
import { dueDate, plannedIn } from "../engine/schedule";
import type { AutomaticEntry } from "../engine/types";
import { idFor } from "../local/ids";
import type { DataOf } from "../local/records";
import type { LocalState } from "../local/types";
import { settingsOf } from "../views/support";
import { countsItsPayments, entryDueOf, repayWrites } from "./account-month";
import {
  closedMonthsOf,
  ledgerCalendar,
  ledgerMonthInput,
  ledgerRules,
  ledgerTransactions,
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
 * How far back a pass looks: the ten years up to today's month. Payments of
 * an older month than that are never filled in.
 */
export const AUTOMATIC_MONTHS = 120;
/**
 * Entries a pass writes before it stops, at a month's end. The store saves
 * them and runs the next pass (`more`), so a long catch-up lands in steps.
 */
export const AUTOMATIC_BATCH = 60;

/**
 * The id a due entry is written under; null when its payment is logged
 * already, live or deleted. With no account on its own month, the line and
 * the month are the payment.
 *
 * Once an account has its own month, a line edited after its payments were
 * logged can leave a month they paid without a row: from the 3rd to the 12th,
 * novembre whose rent of 3 December is décembre's now. The 12 November is
 * never logged: an older day than one already logged on another due day, or
 * the same occurrence in the same calendar month.
 */
function entryIdOf(
  state: LocalState,
  entry: AutomaticEntry,
  line: Line,
  first: MonthKey,
  ctx: RowContext,
): Id | null {
  const key = [entry.lineId, entry.occurrenceMonth];
  const id = idFor("transaction", key);
  const stored = state.record("transaction", id);
  const other = idFor("transaction", [...key, entry.date]);
  const otherId = () =>
    state.record("transaction", other) === null ? other : null;
  if (!ownMonthAccounts(ctx.accounts)) {
    if (stored === null) return id;
    // Back on the budget's month: the entry logged for this one on the
    // account's earlier day went with it (`placeAgain`).
    const moved =
      stored.data?.source === "automatic" &&
      stored.data.lineId === line.id &&
      dueOnOf(stored.data) <
        budgetMonthRange(entry.occurrenceMonth, ctx.rules).start &&
      !sameMonth(dueOnOf(stored.data), entry.date);
    return moved ? otherId() : null;
  }

  const logged = state
    .records("transaction")
    .flatMap(({ data }) =>
      data?.source === "automatic" && data.lineId === entry.lineId
        ? [data]
        : [],
    );
  const madeUp = logged.some(
    (row) =>
      dueOnOf(row) > entry.date &&
      paymentOfEntry(line, dueOnOf(row), first, ctx) === null,
  );
  if (madeUp) return null;
  if (logged.some((row) => dueOnOf(row) === entry.date)) return null;
  if (stored === null) return id;
  // Wiped, or the same payment under a day changed since: not again.
  if (!stored.data || sameMonth(dueOnOf(stored.data), entry.date)) return null;
  return otherId();
}

const laterMonth = (a: MonthKey, b: MonthKey) =>
  monthNumber(b) > monthNumber(a) ? b : a;

/** The day an automatic entry was due; its date for one logged by the server. */
const dueOnOf = (row: TxRow) => entryDueOf(row) ?? row.date;

const sameMonth = (a: IsoDate, b: IsoDate) => monthOf(a) === monthOf(b);

/**
 * The automatic entries due by `today` and not yet written, live or deleted:
 * deterministic ids, zero clock. The oldest months first, `AUTOMATIC_BATCH`
 * entries or a little more: whole months. Whether setup is done is the
 * command's to check.
 */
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
  const calendar = ledgerCalendar(state, withoutStart(rules));
  const { accounts } = calendar;
  const current = [
    rules,
    ...accounts
      .filter((a) => a.archivedAt === null)
      .map((a) => accountRules(a, rules)),
  ]
    .map((r) => budgetMonthOf(today, r))
    .reduce(laterMonth);
  const oldest = addMonths(current, 1 - AUTOMATIC_MONTHS);
  const reach = [lastClose ? addMonths(lastClose, 1) : first, oldest].reduce(
    laterMonth,
    first,
  );

  const writes: RecordWrite[] = [];
  let logged = 0;
  let now = state;
  for (
    let month = reach;
    logged < AUTOMATIC_BATCH && monthNumber(month) <= monthNumber(current);
    month = addMonths(month, 1)
  ) {
    const paidLoans = new Set<Id>();
    for (const entry of automaticToLog(ledgerMonthInput(now, month), today)) {
      // Two successive pushes can each look like a complete pull. Never
      // stamp a default payment between the line and its custom amounts.
      const keys = now.get("line", entry.lineId)?.instalmentOverrideIds;
      if (keys?.some((key) => !now.record("lineOverride", key))) continue;
      const accountId = entry.accountId ?? fallbackAccount;
      // Do not redirect a scheduled charge to a different account. A restore
      // or reassignment can still log it once while the month is open.
      if (
        accountId === null ||
        now.get("account", accountId)?.archivedAt !== null
      ) {
        continue;
      }
      if (
        entry.type === "transfer" &&
        (!entry.toAccountId ||
          entry.toAccountId === accountId ||
          now.get("account", entry.toAccountId)?.archivedAt !== null ||
          !entry.toPotId ||
          now.get("pot", entry.toPotId)?.archivedAt !== null)
      )
        continue;
      const line = now.get("line", entry.lineId);
      if (line === null) continue;
      // This month's candidates were read together. Only a bill actually
      // posted earlier in this pass can have settled another on the same loan.
      const loanId = line.loanAccountId;
      if (
        loanId !== null &&
        paidLoans.has(loanId) &&
        !loanCoversPayment(
          { ...calendar, transactions: ledgerTransactions(now) },
          loanId,
          entry.date,
          entry.amount,
        )
      )
        continue;
      const id = entryIdOf(now, entry, line, first, calendar);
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
      logged += 1;
      if (loanId !== null) paidLoans.add(loanId);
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

/**
 * What an entry due on `date` paid, by the line as it is now: entries with the
 * same answer are one payment. Null when the line's current due day doesn't
 * explain the date (it was edited since): nobody can tell what it paid.
 *
 * It is the date itself, save on a monthly line of its own month that a start
 * day of 29 to 31 cuts short: the rent of 28 February is planned on the 27th
 * there, so both are the 28th's. Only while the line hasn't been edited since:
 * moved from the 27th to the 28th, it paid twice.
 */
function paymentOfEntry(
  line: Line,
  date: IsoDate,
  first: MonthKey,
  ctx: RowContext,
): IsoDate | null {
  if (line.dueDay === null) return null;
  const [y, m] = parseMonthKey(monthOf(date));
  const last = lastDayOfMonth(y, m);
  const nominal = makeIsoDate(y, m, Math.min(line.dueDay, last));
  if (date === nominal) return date;
  if (monthPlanning(line, date, first, ctx) === null) return null;
  const cutShort =
    line.frequency === "monthly" &&
    lineRules(line, ctx) !== ctx.rules &&
    line.dueDay >= last &&
    date === makeIsoDate(y, m, last - 1) &&
    line.updatedAt.slice(0, 10) < date;
  return cutShort ? nominal : date;
}

/** Whether the entry was logged for the line, not put on it by hand since. */
function loggedFor(line: Line, row: TxRow): boolean {
  if (row.occurrenceMonth === null) return false;
  const key = [line.id, row.occurrenceMonth];
  return (
    row.id === idFor("transaction", key) ||
    row.id === idFor("transaction", [...key, dueOnOf(row)])
  );
}

/** A payment's entries, and the month that plans it (null: none does). */
type Payment = { line: Line; rows: TxRow[]; month: MonthKey | null };

/**
 * The automatic entries by payment (`paymentOfEntry`), those the line's
 * current due day explains. Two that their own months both plan are two
 * payments (the budget's own change keeps both).
 */
function paymentsOf(
  state: LocalState,
  first: MonthKey,
  ctx: RowContext,
): Payment[] {
  const groups = new Map<string, { line: Line; rows: TxRow[] }>();
  for (const record of state.records("transaction")) {
    const row = transactionRowOf(record);
    const due = row && entryDueOf(row);
    const line = row?.lineId ? state.get("line", row.lineId) : null;
    if (!row || !due || !line) continue;
    const payment = paymentOfEntry(line, due, first, ctx);
    if (payment === null) continue;
    const key = `${line.id}:${payment}`;
    const group = groups.get(key);
    if (group) group.rows.push(row);
    else groups.set(key, { line, rows: [row] });
  }
  return [...groups.values()].flatMap(({ line, rows }) => {
    if (rows.every((r) => r.deletedAt !== null)) return [];
    // Even the last account can return to the budget's calendar. Settle its
    // old payment before logging the same due date under a new month id.
    if (!rows.every((r) => loggedFor(line, r))) return [];
    const planned = rows.map((r) =>
      monthPlanning(line, dueOnOf(r), first, ctx),
    );
    const inPlace = rows.filter(
      (r, i) => planned[i] !== null && planned[i] === countedMonthOf(r, ctx),
    );
    if (new Set(inPlace.map(dueOnOf)).size > 1) return [];
    const month = planned.find((m) => m !== null) ?? null;
    return [{ line, rows, month }];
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
 *   one that does, as `placeAgain` would have moved it. Both months open. On
 *   a line that counts its payments (`countsItsPayments`), only into a month
 *   none has settled: beside another, the month it left would be paid again,
 *   and a purchase in 3 paid 4 times.
 */
export function settleEntries(
  state: LocalState,
  rules: MonthStartRule[],
  ctx: CommandContext,
): RecordWrite[] {
  const first = rules[0]?.fromMonth;
  if (first === undefined) return [];
  const calendar = ledgerCalendar(state, withoutStart(rules));
  const closed = new Set(closedMonthsOf(state));
  const writes = new LedgerWrites();
  let now = state;
  // A month taken by an entry that moves on is free once it has: those wait.
  let waiting: Payment[] = [];
  const settle = ({ line, rows, month }: Payment) => {
    const row = rows[0] as TxRow;
    let these: RecordWrite[];
    if (rows.length > 1) {
      const out = ledgerOutcome(() => ({
        writes: mergeEntries(now, rows, month, calendar, ctx),
        result: null,
        notes: [],
      }));
      // Refused (a pot gone since): both stay, for the person to see.
      if ("error" in out) return;
      these = out.writes;
    } else {
      // Changed since it was logged: its month may be the person's.
      if (row.updatedAt !== row.createdAt) return;
      const counted = countedMonthOf(row, calendar);
      if (month === null || month === counted) return;
      if (closed.has(month) || closed.has(counted)) return;
      if (countsItsPayments(line) && hasRowIn(now, line.id, month, calendar)) {
        waiting.push({ line, rows, month });
        return;
      }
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
  };
  let todo = paymentsOf(state, first, calendar);
  let before: number;
  do {
    before = todo.length;
    waiting = [];
    for (const payment of todo) settle(payment);
    todo = waiting;
  } while (todo.length < before);
  return writes.list();
}

/** Whether the line has a row in the month, a deleted one included: its payment is settled. */
const hasRowIn = (
  state: LocalState,
  lineId: Id,
  month: MonthKey,
  ctx: RowContext,
): boolean =>
  state.records("transaction").some((record) => {
    const row = transactionRowOf(record);
    return row?.lineId === lineId && countedMonthOf(row, ctx) === month;
  });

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
    const setupDone = (settingsOf(state)?.setupDoneAt ?? null) !== null;
    const logged = setupDone ? materializeAutomatic(now, ctx.today) : [];
    // With every account on the budget's month an entry is known by its month
    // alone: one another device logged on an account's old month shows once
    // this one is logged.
    now = ledgerWithWrites(now, logged, ctx);
    const again = logged.length > 0 ? settleEntries(now, rules, ctx) : [];
    const count = logged.filter((w) => w.kind === "transaction").length;
    return {
      writes: [...settled, ...logged, ...again],
      result: {
        logged: count,
        ...(count >= AUTOMATIC_BATCH ? { more: true as const } : {}),
      },
      notes: [],
    };
  },
};
