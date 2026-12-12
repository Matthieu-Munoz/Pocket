// Derived late changes (design §5.3; plan, Task L3), and the ledger's reads.
//
// A closed month's late change is never stored: for each closed month `S`,
// the amount carried into the first open month is `lateChange(S, now)` (its
// left to spend recomputed less its snapshot's) minus what later closes
// already took in from it (`lateChangesIn[S]`, frozen by `month.close`).
// Every device with the same records computes the same carries. A close's
// frozen amounts are carries into that closed month (`frozenLateChanges`),
// so recomputing it gives its snapshot again.
//
// A carry's time comes from the records too: the closed-month log of its
// source month (every write that moves a late change logs there), between
// the latest live close that already took the month's late change in (the
// month's own close, or a later one's `lateChangesIn`) and the absorbing
// close, if any. Created at the first such write, updated at the last, as the
// legacy carry stamped by each write that moved it; the check-in's
// `lateChanges` lists it in that week. Nothing logged: the latest close's
// time.
//
// Stored `carriedEntry` records with reason `lateChange` (the legacy store's,
// kept by the import so its export round-trips) are not read: the derived
// carries replace them.
//
// The ledger's reads live here too, one place for the commands that need the
// engine's input over the local state (automatic entries, pot coverage, the
// late changes themselves):
//
// - transactions: live rows, and soft-deleted ones (a tombstone that still
//   has its row; the row's `deletedAt` is the record's), tag ids read as
//   names. A tombstoned before-Pocket row is gone, as the legacy store's hard
//   delete: setup step 6 run again replaces the month's before-Pocket rows
//   with tombstones (`beforePocket.set`), and a before-Pocket row deleted by
//   hand reads the same, so it never keeps its line handled. A line that
//   isn't a live record reads as none (_Hors plan_, the legacy
//   `on delete set null`).
// - pending transfers: live ones and every tombstone that still has its row
//   (deleted ones), `deletedAt` set from the record when the row lacks it.
import type { Group } from "../domain/groups";
import type { ClosedMonthEdit } from "../domain/habits";
import type { CarriedEntry, MonthClose } from "../domain/months";
import type { Cents, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { potBalance } from "../engine/balances";
import {
  addMonths,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import { closePreview } from "../engine/close";
import type { MonthInput, PlanContext } from "../engine/types";
import { idFor } from "../local/ids";
import type { DataOf } from "../local/records";
import type { LocalRecord, LocalState } from "../local/types";

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The month start rules, oldest first (empty before setup's start day). */
export function ledgerRules(state: LocalState): MonthStartRule[] {
  return state
    .all("monthStartRule")
    .map(({ fromMonth, startDay }) => ({ fromMonth, startDay }))
    .sort((a, b) => cmp(a.fromMonth, b.fromMonth));
}

/** Sort order, then creation, then id (the server's `listOrder`). */
export function byListOrder<
  T extends { sortOrder: number; createdAt: string; id: string },
>(a: T, b: T): number {
  return (
    a.sortOrder - b.sortOrder ||
    cmp(a.createdAt, b.createdAt) ||
    cmp(a.id, b.id)
  );
}

/** Tag names in the server's order: case-insensitively, then as spelled. */
export function sortTagNames(names: readonly string[]): string[] {
  return [...names].sort(
    (a, b) => cmp(a.toLowerCase(), b.toLowerCase()) || cmp(a, b),
  );
}

/** Every tag record's name by id (a tag is never deleted, but read tolerantly). */
export function tagNamesById(state: LocalState): Map<string, string> {
  const names = new Map<string, string>();
  for (const r of state.records("tag")) {
    if (r.data) names.set(r.id, r.data.name);
  }
  return names;
}

type TransactionRow = DataOf<"transaction">;

/**
 * A transaction record's row as commands read it: live, or soft-deleted
 * (`deletedAt` from the record when its row lacks it); null when it was never
 * seen or is wiped. A deleted row can be restored, a replaced before-Pocket
 * one included (nothing offers it); the engine leaves the latter out
 * (`ledgerTransactions`).
 */
export function transactionRowOf(
  record: LocalRecord<"transaction"> | null,
): TransactionRow | null {
  if (!record?.data) return null;
  if (record.deletedAt === null || record.data.deletedAt !== null) {
    return record.data;
  }
  return { ...record.data, deletedAt: record.deletedAt };
}

/** Whether the engine reads the row: a tombstoned before-Pocket row is gone. */
export function isLedgerRow(row: TransactionRow): boolean {
  return !(row.beforePocket && row.deletedAt !== null);
}

/** A pending transfer record's row, deleted or not (`deletedAt` from the record when its row lacks it). */
export function pendingRowOf(
  record: LocalRecord<"pendingTransfer"> | null,
): PendingTransfer | null {
  if (!record?.data) return null;
  if (record.deletedAt === null || record.data.deletedAt !== null) {
    return record.data;
  }
  return { ...record.data, deletedAt: record.deletedAt };
}

/**
 * The engine's rows: live and soft-deleted transactions (tombstoned
 * before-Pocket ones left out), tag names, gone lines as none. Every reader
 * that feeds the engine goes through it.
 */
export function ledgerTransactions(state: LocalState): Transaction[] {
  const names = tagNamesById(state);
  const out: Transaction[] = [];
  for (const record of state.records("transaction")) {
    const row = transactionRowOf(record);
    if (!row || !isLedgerRow(row)) continue;
    const lineId =
      row.lineId !== null && state.get("line", row.lineId) === null
        ? null
        : row.lineId;
    out.push({
      ...row,
      lineId,
      tags: sortTagNames(
        row.tags.flatMap((id) => {
          const name = names.get(id);
          return name === undefined ? [] : [name];
        }),
      ),
    });
  }
  return out;
}

/** Every pending transfer with its row, deleted ones included. */
export function ledgerPendingTransfers(state: LocalState): PendingTransfer[] {
  return state
    .records("pendingTransfer")
    .flatMap((r) => {
      const row = pendingRowOf(r);
      return row ? [row] : [];
    })
    .sort((a, b) => cmp(a.createdAt, b.createdAt) || cmp(a.id, b.id));
}

/** The closes, live and reopened, by month. */
function closesOf(state: LocalState): MonthClose[] {
  return state.all("monthClose").sort((a, b) => cmp(a.month, b.month));
}

const isLive = (c: MonthClose) => c.reopenedAt === null;

/** The months with a live close (closed, not reopened). */
export function closedMonthsOf(state: LocalState): MonthKey[] {
  return closesOf(state)
    .filter(isLive)
    .map((c) => c.month);
}

/** Whether `month` has a live close. */
export function isMonthClosedIn(state: LocalState, month: MonthKey): boolean {
  return closesOf(state).some((c) => c.month === month && isLive(c));
}

function firstOpenFrom(
  closes: MonthClose[],
  rules: MonthStartRule[],
): MonthKey | null {
  const first = rules[0]?.fromMonth;
  if (first === undefined) return null;
  const last = closes.filter(isLive).at(-1);
  if (!last) return first;
  const after = addMonths(last.month, 1);
  // Month keys compare as strings.
  if (after < first) return first;
  return after;
}

/**
 * The first open month: the one after the latest live close (months close in
 * order), else the first budget month; null before setup's start day. Late
 * changes are carried into it.
 */
export function ledgerFirstOpenMonth(state: LocalState): MonthKey | null {
  return firstOpenFrom(closesOf(state), ledgerRules(state));
}

/** A late change carried from `from` into `into`, as the engine reads carried entries. */
function lateEntry(
  from: MonthKey,
  into: MonthKey,
  amount: Cents,
  at: Stamps,
): CarriedEntry {
  return {
    id: idFor("carriedEntry", [into, "lateChange", from]),
    createdAt: at.createdAt,
    updatedAt: at.updatedAt,
    intoMonth: into,
    amount,
    reason: "lateChange",
    fromMonth: from,
    lineId: null,
  };
}

type Stamps = { createdAt: string; updatedAt: string };

/**
 * When the late change carried from `from` into `into` moved: the first and
 * last of `from`'s log since the latest live close of a month in
 * [`from`, `into`) (what earlier closes took in is theirs), before `until`
 * (the absorbing close's time, for a frozen carry). Nothing logged: that
 * latest close's time, or `until`.
 */
function stampsOf(
  closes: MonthClose[],
  edits: ClosedMonthEdit[],
  from: MonthKey,
  into: MonthKey,
  until: string | null,
): Stamps {
  let since = "";
  for (const c of closes) {
    if (isLive(c) && c.month >= from && c.month < into && c.closedAt > since) {
      since = c.closedAt;
    }
  }
  const times = edits
    .filter(
      (e) =>
        e.month === from &&
        e.createdAt >= since &&
        (until === null || e.createdAt < until),
    )
    .map((e) => e.createdAt)
    .sort(cmp);
  const first = times[0];
  const last = times.at(-1);
  if (first !== undefined && last !== undefined) {
    return { createdAt: first, updatedAt: last };
  }
  const at = until ?? since;
  return { createdAt: at, updatedAt: at };
}

function frozenFrom(
  closes: MonthClose[],
  edits: ClosedMonthEdit[],
): CarriedEntry[] {
  const out: CarriedEntry[] = [];
  for (const close of closes.filter(isLive)) {
    for (const [from, amount] of Object.entries(close.lateChangesIn).sort(
      ([a], [b]) => cmp(a, b),
    )) {
      if (amount === 0) continue;
      const month = from as MonthKey;
      out.push(
        lateEntry(
          month,
          close.month,
          amount,
          stampsOf(closes, edits, month, close.month, close.closedAt),
        ),
      );
    }
  }
  return out;
}

/**
 * The late changes each live close froze when it closed (`lateChangesIn`),
 * as carries into that closed month: recomputing the month reads them as its
 * close did. A reopened close's are released.
 */
export function frozenLateChanges(state: LocalState): CarriedEntry[] {
  return frozenFrom(closesOf(state), state.all("closedMonthEdit"));
}

/** What every month's input shares: the plan and history, the stored carries apart. */
type Context = Omit<PlanContext, "carried"> & {
  /** Stored carries (rollover, leftover), legacy late changes left out. */
  stored: CarriedEntry[];
  /** The closed-month log, for the carries' times. */
  edits: ClosedMonthEdit[];
};

function contextOf(state: LocalState): Context {
  const transactions = ledgerTransactions(state);
  const pendingTransfers = ledgerPendingTransfers(state);
  const starts = new Map<string, IsoDate>();
  for (const r of state.records("account")) {
    if (r.data) starts.set(r.id, r.data.startingDate);
  }
  const pots = state
    .all("pot")
    .sort(byListOrder)
    .map((pot) => ({
      ...pot,
      ...potBalance(
        pot,
        transactions,
        pendingTransfers,
        // An account gone from under its pot: nothing is dated before it.
        starts.get(pot.accountId) ?? ("0000-01-01" as IsoDate),
      ),
    }));
  return {
    rules: ledgerRules(state),
    groups: state.all("group").sort(byListOrder) as Group[],
    lines: state.all("line").sort(byListOrder),
    overrides: state
      .all("lineOverride")
      .sort((a, b) => cmp(a.lineId, b.lineId) || cmp(a.month, b.month)),
    transactions,
    pendingTransfers,
    pots,
    accounts: state.all("account").sort(byListOrder),
    closes: closesOf(state),
    edits: state.all("closedMonthEdit"),
    stored: state
      .all("carriedEntry")
      .filter((c) => c.reason !== "lateChange")
      .sort(
        (a, b) =>
          cmp(a.intoMonth, b.intoMonth) || cmp(a.createdAt, b.createdAt),
      ),
  };
}

function inputFrom(
  ctx: Context,
  month: MonthKey,
  carried: CarriedEntry[],
): MonthInput {
  const { stored: _stored, edits: _edits, ...plan } = ctx;
  return {
    ...plan,
    month,
    range: budgetMonthRange(month, ctx.rules),
    carried,
  };
}

function lateChangesFrom(ctx: Context, into: MonthKey): CarriedEntry[] {
  const live = ctx.closes.filter(isLive);
  const frozen = frozenFrom(ctx.closes, ctx.edits);
  const out: CarriedEntry[] = [];
  for (const close of live) {
    if (close.month >= into) continue;
    const input = inputFrom(ctx, close.month, [...ctx.stored, ...frozen]);
    const total = closePreview(input, []).lateChange;
    const taken = live.reduce(
      (sum, c) => sum + (c.lateChangesIn[close.month] ?? 0),
      0,
    );
    const amount = total - taken;
    if (amount !== 0) {
      out.push(
        lateEntry(
          close.month,
          into,
          amount,
          stampsOf(ctx.closes, ctx.edits, close.month, into, null),
        ),
      );
    }
  }
  return out;
}

/**
 * The late changes carried into `firstOpenMonth` (`ledgerFirstOpenMonth`),
 * one per closed month whose net moved since its close and since what later
 * closes took in: derived, never stored. Deterministic ids
 * (`idFor("carriedEntry", [into, "lateChange", from])`). `month.close` freezes
 * them in its `lateChangesIn`.
 */
export function lateChangeCarries(
  state: LocalState,
  firstOpenMonth: MonthKey,
): CarriedEntry[] {
  const ctx = contextOf(state);
  if (ctx.rules.length === 0) return [];
  return lateChangesFrom(ctx, firstOpenMonth);
}

/**
 * The engine's input for `month` over the local state, as the ledger's
 * commands read it: the whole history (every formula picks its own rows),
 * the pots' balances over it, and the carries: stored rollovers and
 * leftovers, the closes' frozen late changes and the derived ones into the
 * first open month. Throws before setup's start day (no rules); callers
 * check `ledgerRules` first. (The screens' input is `monthInputFor`, views.)
 */
export function ledgerMonthInput(
  state: LocalState,
  month: MonthKey,
): MonthInput {
  const ctx = contextOf(state);
  const first = firstOpenFrom(ctx.closes, ctx.rules);
  const derived = first ? lateChangesFrom(ctx, first) : [];
  return inputFrom(ctx, month, [
    ...ctx.stored,
    ...frozenFrom(ctx.closes, ctx.edits),
    ...derived,
  ]);
}
