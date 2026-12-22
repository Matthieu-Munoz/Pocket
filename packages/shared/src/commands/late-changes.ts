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
// A legacy close's baseline: a close the legacy server stored need not
// recompute to its snapshot (the seed's juillet → octobre have a snapshot and
// no rows; the server never recomputed a closed month, it carried each
// write's delta). What its month recomputes to at the import, beyond its
// snapshot and the late changes the legacy server carried from it, is no late
// change: the import (`legacyBaselines`) stores it in the close's own
// `lateChangesIn` under its own month, which reads as already taken in, never
// as a carry into the month itself. A close made here recomputes to its
// snapshot and has none; reopening drops it with the rest of `lateChangesIn`.
// The export leaves it out (`withoutBaseline`), the legacy shape, and the
// import rebuilds it.
//
// The ledger's reads live here too, one place for the commands that need the
// engine's input over the local state (automatic entries, pot coverage, the
// late changes themselves):
//
// - transactions: live rows, and soft-deleted ones (a tombstone that still
//   has its row; the row's `deletedAt` is the record's), tag ids read as
//   names, as the legacy store's soft delete: a before-Pocket row deleted by
//   hand still keeps its line handled. A purged row (no data) is gone, as
//   the legacy hard delete: setup step 6 run again purges the month's
//   before-Pocket rows (`beforePocket.set`). A line that isn't a live record
//   reads as none (_Hors plan_, the legacy `on delete set null`).
// - pending transfers: live ones and every tombstone that still has its row
//   (deleted ones), `deletedAt` set from the record when the row lacks it.
import type { Group } from "../domain/groups";
import type { ClosedMonthEdit } from "../domain/habits";
import type { CarriedEntry, FirstMonth, MonthClose } from "../domain/months";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import type { RowContext } from "../engine/account-months";
import { potBalance } from "../engine/balances";
import {
  addMonths,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import { closePreview } from "../engine/close";
import { countedInput, withPaid } from "../engine/first-month";
import type { MonthInput, PlanContext } from "../engine/types";
import { idFor, settlementId } from "../local/ids";
import type { DataOf } from "../local/records";
import type { LocalRecord, LocalState } from "../local/types";
import { scoped } from "../views/read-scope";

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The first month's start as stored (`month.begin`), or null. */
export function firstMonthRecord(state: LocalState): FirstMonth | null {
  return state.get("firstMonth", idFor("firstMonth", []));
}

/**
 * The rules, oldest first, with the first month's start on the first one, and
 * the payments its opening holds by the month they count for now (`withPaid`):
 * every reader of the rules gets them, so no month is computed without them.
 * Derived once per read scope.
 */
export function withStart(
  state: LocalState,
  rules: MonthStartRule[],
): MonthStartRule[] {
  const record = firstMonthRecord(state);
  const [first, ...others] = rules;
  if (!record || !first) return rules;
  const { at, day, opening, passed, later, held } = record;
  const start = { at, day, opening, passed, later, held };
  const calendar = JSON.stringify(
    rules.map(({ fromMonth, startDay }) => [fromMonth, startDay]),
  );
  return scoped(state, `withStart:${calendar}`, () =>
    withPaid(
      state
        .records("transaction")
        .map(transactionRowOf)
        .filter((row) => row !== null),
      ledgerCalendar(state, [{ ...first, start }, ...others]),
    ),
  );
}

/** The month start rules, oldest first (empty before setup's start day). */
export function ledgerRules(state: LocalState): MonthStartRule[] {
  return withStart(
    state,
    state
      .all("monthStartRule")
      .map(({ fromMonth, startDay }) => ({ fromMonth, startDay }))
      .sort((a, b) => cmp(a.fromMonth, b.fromMonth)),
  );
}

/**
 * What a row's month is read from (`countedMonthOf`): the rules (those given,
 * or the stored ones), every line and every account, archived ones included.
 */
export function ledgerCalendar(
  state: LocalState,
  rules: MonthStartRule[] = ledgerRules(state),
): RowContext {
  return { rules, lines: state.all("line"), accounts: state.all("account") };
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
 * seen, is wiped, or was purged (a before-Pocket row replaced by
 * `beforePocket.set`, gone for good).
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
 * The engine's rows: live and soft-deleted transactions (purged ones are
 * gone), tag names, gone lines as none. Every reader that feeds the engine
 * goes through it.
 */
export function ledgerTransactions(state: LocalState): Transaction[] {
  const names = tagNamesById(state);
  const out: Transaction[] = [];
  for (const record of state.records("transaction")) {
    const row = transactionRowOf(record);
    if (!row) continue;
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

/**
 * Two caught-up peers can close before either receives the other's choice.
 * Carry and transfer have different IDs. Honor the winning close's explicit
 * zero share without erasing any records or inferring legacy splits.
 */
export function ledgerCarries(state: LocalState): CarriedEntry[] {
  const closes = new Map(
    state
      .all("monthClose")
      .filter((c) => c.reopenedAt === null)
      .map((c) => [c.month, c]),
  );
  const settled = new Map<MonthKey, number>();
  const outstanding = new Set<MonthKey>();
  for (const p of storedPendingTransfers(state)) {
    if (p.deletedAt !== null || p.sourceMonth === null || p.kind === "potRepay")
      continue;
    if (p.doneAt === null) {
      outstanding.add(p.sourceMonth);
      continue;
    }
    const amount = p.kind === "leftoverToPot" ? p.amount : -p.amount;
    settled.set(p.sourceMonth, (settled.get(p.sourceMonth) ?? 0) + amount);
  }
  return state.all("carriedEntry").flatMap((c) => {
    if (c.reason !== "leftover" || c.fromMonth === null) return [c];
    const close = closes.get(c.fromMonth);
    if (!close?.leftoverSplit) return [c];
    const split = close.leftoverSplit;
    if (split.nextMonth === 0) return [];
    // A competing transfer may already have settled by the time the
    // other decision wins. As on reclose, carry only what is left
    // after *all* completed transfers, including earlier closes exactly once.
    const sent = settled.get(c.fromMonth);
    if (sent === undefined || (split.pot !== 0 && outstanding.has(c.fromMonth)))
      return [c];
    const amount = close.snapshot.leftover - sent;
    return amount === 0 ? [] : [{ ...c, amount }];
  });
}

/** Every pending transfer with its row, deleted ones included. */
export function storedPendingTransfers(state: LocalState): PendingTransfer[] {
  return state
    .records("pendingTransfer")
    .flatMap((r) => {
      const row = pendingRowOf(r);
      return row ? [row] : [];
    })
    .sort((a, b) => cmp(a.createdAt, b.createdAt) || cmp(a.id, b.id));
}

/**
 * A pot's two payers can both have moved the money before syncing. The
 * accounts and the confirmation keep the full bank movement. Attribute
 * only the funded share to the pot when those payments meet. Replay by
 * entry time, so tomorrow's deposit cannot pay for yesterday's shortfall.
 */
function assignSettlements(
  state: LocalState,
  rows: PendingTransfer[],
  transactions: Transaction[],
) {
  const settlements = new Map(
    rows.flatMap((p) =>
      p.kind === "potRepay" &&
      p.doneAt &&
      !p.deletedAt &&
      p.transferTransactionId
        ? [[p.transferTransactionId, p] as const]
        : [],
    ),
  );
  if (!settlements.size) return rows;
  const assigned = new Map<Id, Cents>();
  const balances = new Map<Id, Cents>();
  const ordered = transactions
    .filter((t) => !t.deletedAt && !t.beforePocket && (t.potId || t.toPotId))
    .sort(
      (a, b) =>
        cmp(a.createdAt, b.createdAt) ||
        Number(settlements.has(a.id)) - Number(settlements.has(b.id)) ||
        cmp(a.id, b.id),
    );
  for (const t of ordered) {
    for (const id of new Set([t.potId, t.toPotId])) {
      const pot = id && state.get("pot", id);
      if (
        !id ||
        !pot ||
        t.date <
          (state.record("account", pot.accountId)?.data?.startingDate ?? "")
      )
        continue;
      let amount = balances.get(id) ?? pot.startingBalance;
      if (t.type === "adjustment" && t.potId === id) amount += t.amount;
      if (t.type === "transfer") {
        if (t.toPotId === id) amount += t.amount;
        if (t.potId === id) {
          const slip = settlements.get(t.id);
          if (slip?.fromPotId === id && amount < t.amount) {
            const share = Math.max(0, amount);
            assigned.set(slip.id, share);
            amount -= share;
          } else amount -= t.amount;
        }
      }
      balances.set(id, amount);
    }
  }
  return rows.map((p) =>
    assigned.has(p.id) ? { ...p, potContribution: assigned.get(p.id) } : p,
  );
}

/**
 * A newer reservation revision can beat a confirmation during a merge.
 * Its matching bank movement still exists. Do not offer to pay it again.
 * Use the confirmation's identity, never an amount/date coincidence.
 */
function confirmedRepayments(state: LocalState, rows: PendingTransfer[]) {
  if (!rows.some((p) => p.kind === "potRepay" && !p.doneAt && !p.deletedAt))
    return rows;
  const byOperation = new Map(
    state
      .all("transaction")
      .flatMap((t) =>
        t.type === "transfer" && t.clientOpId
          ? [[t.clientOpId, t] as const]
          : [],
      ),
  );
  return rows.map((p) => {
    if (p.kind !== "potRepay" || p.doneAt || p.deletedAt) return p;
    const id = settlementId(p.id, p.transferTransactionId);
    const tx = state.get("transaction", id) ?? byOperation.get(id);
    if (
      !tx ||
      tx.deletedAt ||
      tx.beforePocket ||
      tx.type !== "transfer" ||
      tx.potId !== p.fromPotId ||
      tx.accountId !== p.fromAccountId ||
      tx.toAccountId !== p.toAccountId ||
      tx.toPotId !== p.toPotId
    )
      return p;
    return {
      ...p,
      doneAt: tx.createdAt,
      amount: tx.amount,
      transferTransactionId: tx.id,
    };
  });
}

/**
 * Offline edits can independently create different repayment IDs for one
 * purchase. Read at most one outstanding instruction for the winning row.
 * Keep completed transfers (money already moved), tombstones (undo), and
 * the raw export intact. An absent source cannot authorize
 * a payment, even if a purge has removed the tombstone data.
 */
export function ledgerPendingTransfers(
  state: LocalState,
  clipped?: Map<Id, Cents>,
): PendingTransfer[] {
  const kept = new Set(
    state
      .all("monthClose")
      .filter((c) => c.reopenedAt === null && c.leftoverSplit?.pot === 0)
      .map((c) => c.month),
  );
  const rows = storedPendingTransfers(state).filter(
    (p) =>
      (p.kind !== "leftoverToPot" && p.kind !== "coverFromPot") ||
      p.deletedAt !== null ||
      p.doneAt !== null ||
      p.sourceMonth === null ||
      !kept.has(p.sourceMonth),
  );
  const confirmed = confirmedRepayments(state, rows);
  const winners = new Map<Id, PendingTransfer>();
  for (const p of confirmed) {
    const id = p.sourceTransactionId;
    if (p.kind !== "potRepay" || id === null || p.deletedAt !== null) continue;
    const expense = transactionRowOf(state.record("transaction", id));
    if (
      p.doneAt === null &&
      (!expense ||
        expense.deletedAt !== null ||
        p.amount > expense.amount ||
        expense.type !== "expense" ||
        expense.paidFromPotId !== p.fromPotId ||
        expense.accountId !== p.toAccountId)
    )
      continue;
    const previous = winners.get(id);
    // An amount may have been deliberately lowered. Never promote another
    // device's instruction solely because that device edited it later.
    // Prefer the instruction created with the winning purchase revision.
    const rank = (row: PendingTransfer) =>
      Number(row.createdAt === expense?.updatedAt) * 2 +
      Number(row.amount === expense?.amount);
    if (
      !previous ||
      (previous.doneAt === null &&
        (p.doneAt !== null ||
          rank(p) > rank(previous) ||
          (rank(p) === rank(previous) &&
            (p.createdAt > previous.createdAt ||
              (p.createdAt === previous.createdAt && p.id > previous.id)))))
    )
      winners.set(id, p);
  }
  const selected = confirmed.filter(
    (p) =>
      p.kind !== "potRepay" ||
      p.sourceTransactionId === null ||
      p.doneAt !== null ||
      p.deletedAt !== null ||
      winners.get(p.sourceTransactionId) === p,
  );
  // Two offline purchases can each reserve the last cents of the same pot.
  // Keep the original instructions for sync/export. Posted transfers already
  // move the balance, and a close already promised its cover. Allocate what
  // remains to outstanding purchases in stable creation order (id breaks ties).
  // Confirmation freezes the effective amount, not the original request.
  const available = new Map<Id, Cents>();
  if (!selected.some((p) => p.kind === "potRepay" && !p.deletedAt))
    return selected;
  const transactions = ledgerTransactions(state);
  const assigned = assignSettlements(state, selected, transactions);
  const cover = assigned.filter(
    (p) => p.kind === "coverFromPot" || p.potContribution !== undefined,
  );
  const effective: PendingTransfer[] = [];
  for (const row of assigned) {
    const id = row.fromPotId;
    if (row.kind !== "potRepay" || id === null || row.doneAt || row.deletedAt) {
      effective.push(row);
      continue;
    }
    let left = available.get(id);
    if (left === undefined) {
      const pot = state.get("pot", id);
      if (!pot) continue;
      const account = state.record("account", pot.accountId)?.data;
      const { balance, owedBack } = potBalance(
        pot,
        transactions,
        cover,
        account?.startingDate ?? ("0000-01-01" as IsoDate),
      );
      left = Math.max(0, balance - owedBack);
    }
    const amount = Math.min(row.amount, left);
    available.set(id, left - amount);
    if (amount < row.amount) clipped?.set(row.id, amount);
    if (amount > 0)
      effective.push(amount === row.amount ? row : { ...row, amount });
  }
  return effective;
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

/**
 * A late change carried from `from` into `into`, as the engine reads carried
 * entries. The legacy server's stored carry from `from` into `into`, if the
 * import brought one, gives it its id and its creation time, and its update
 * time unless a later write moved it: the carry the legacy screens showed.
 */
function lateEntry(
  from: MonthKey,
  into: MonthKey,
  amount: Cents,
  at: Stamps,
  log: Log,
): CarriedEntry {
  const legacy = log.legacy.find(
    (c) => c.fromMonth === from && c.intoMonth === into,
  );
  const updatedAt =
    legacy && !(at.logged && at.updatedAt > legacy.updatedAt)
      ? legacy.updatedAt
      : at.updatedAt;
  return {
    id: legacy?.id ?? idFor("carriedEntry", [into, "lateChange", from]),
    createdAt: legacy?.createdAt ?? at.createdAt,
    updatedAt,
    intoMonth: into,
    amount,
    reason: "lateChange",
    fromMonth: from,
    lineId: null,
  };
}

type Stamps = { createdAt: string; updatedAt: string; logged: boolean };

/** What dates a carry: the closed-month log, and the legacy server's stored late changes. */
type Log = { edits: ClosedMonthEdit[]; legacy: CarriedEntry[] };

function logOf(state: LocalState): Log {
  return {
    edits: state.all("closedMonthEdit"),
    legacy: state.all("carriedEntry").filter((c) => c.reason === "lateChange"),
  };
}

/**
 * When the late change carried from `from` into `into` moved: the first and
 * last of `from`'s log since the latest live close of a month in
 * [`from`, `into`) (what earlier closes took in is theirs), before `until`
 * (the absorbing close's time, for a frozen carry). Nothing logged: that
 * latest close's time, or `until`.
 */
function stampsOf(
  closes: MonthClose[],
  { edits }: Log,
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
    return { createdAt: first, updatedAt: last, logged: true };
  }
  const at = until ?? since;
  return { createdAt: at, updatedAt: at, logged: false };
}

function frozenFrom(closes: MonthClose[], log: Log): CarriedEntry[] {
  const out: CarriedEntry[] = [];
  for (const close of closes.filter(isLive)) {
    for (const [from, amount] of Object.entries(close.lateChangesIn).sort(
      ([a], [b]) => cmp(a, b),
    )) {
      // The close's own month: its legacy baseline, not a carry.
      if (amount === 0 || from === close.month) continue;
      const month = from as MonthKey;
      out.push(
        lateEntry(
          month,
          close.month,
          amount,
          stampsOf(closes, log, month, close.month, close.closedAt),
          log,
        ),
      );
    }
  }
  return out;
}

/**
 * The late changes each live close froze when it closed (`lateChangesIn`),
 * as carries into that closed month: recomputing the month reads them as its
 * close did. A reopened close's are released; a legacy baseline (under the
 * close's own month) is none.
 */
export function frozenLateChanges(state: LocalState): CarriedEntry[] {
  return frozenFrom(closesOf(state), logOf(state));
}

/** What every month's input shares: the plan and history, the stored carries apart. */
type Context = Omit<PlanContext, "carried"> & {
  /** Stored carries (rollover, leftover), legacy late changes left out. */
  stored: CarriedEntry[];
  /** The closed-month log and the legacy late changes, for the carries' ids and times. */
  log: Log;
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
  const rules = ledgerRules(state);
  const lines = state.all("line").sort(byListOrder);
  const accounts = state.all("account").sort(byListOrder);
  return {
    rules,
    groups: state.all("group").sort(byListOrder) as Group[],
    lines,
    overrides: state
      .all("lineOverride")
      .sort((a, b) => cmp(a.lineId, b.lineId) || cmp(a.month, b.month)),
    ...countedInput(transactions, { rules, lines, accounts }),
    pendingTransfers,
    pots,
    accounts,
    closes: closesOf(state),
    log: logOf(state),
    stored: ledgerCarries(state)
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
  const { stored: _stored, log: _log, ...plan } = ctx;
  return {
    ...plan,
    closedMonthEdits: ctx.log.edits,
    month,
    range: budgetMonthRange(month, ctx.rules),
    carried,
  };
}

function lateChangesFrom(ctx: Context, into: MonthKey): CarriedEntry[] {
  const live = ctx.closes.filter(isLive);
  const frozen = frozenFrom(ctx.closes, ctx.log);
  const out: CarriedEntry[] = [];
  for (const close of live) {
    if (close.month >= into) continue;
    const input = inputFrom(ctx, close.month, [...ctx.stored, ...frozen]);
    const total = closePreview(input, []).lateChange;
    // What later closes took in, plus the close's own legacy baseline.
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
          stampsOf(ctx.closes, ctx.log, close.month, into, null),
          ctx.log,
        ),
      );
    }
  }
  return out;
}

/**
 * Each live close's legacy baseline, by month (nonzero ones only): what its
 * month recomputes to beyond its snapshot's left to spend and the late
 * changes the stored legacy `lateChange` carries sent from it, wherever they
 * went. Read over the imported records, `lateChangesIn` already rebuilt from
 * the legacy carries; the import stores each under the close's own month in
 * its `lateChangesIn`, so the month's derived late change is the legacy one.
 * A close made here gives 0.
 */
export function legacyBaselines(state: LocalState): Map<MonthKey, Cents> {
  const out = new Map<MonthKey, Cents>();
  const ctx = contextOf(state);
  if (ctx.rules.length === 0) return out;
  const frozen = frozenFrom(ctx.closes, ctx.log);
  const carried = new Map<MonthKey, Cents>();
  for (const c of state.all("carriedEntry")) {
    if (c.reason !== "lateChange" || c.fromMonth === null) continue;
    carried.set(c.fromMonth, (carried.get(c.fromMonth) ?? 0) + c.amount);
  }
  for (const close of ctx.closes.filter(isLive)) {
    const input = inputFrom(ctx, close.month, [...ctx.stored, ...frozen]);
    const baseline =
      closePreview(input, []).leftToSpend -
      close.snapshot.leftToSpend -
      (carried.get(close.month) ?? 0);
    if (baseline !== 0) out.set(close.month, baseline);
  }
  return out;
}

/** `close` with its legacy baseline (`legacyBaselines`) in `lateChangesIn`, replacing any. */
export function withBaseline(
  close: MonthClose,
  baseline: Cents | undefined,
): MonthClose {
  const { [close.month]: _old, ...rest } = close.lateChangesIn;
  const lateChangesIn = (
    baseline === undefined || baseline === 0
      ? rest
      : { ...rest, [close.month]: baseline }
  ) as MonthClose["lateChangesIn"];
  return { ...close, lateChangesIn };
}

/** A close as the export gives it: its legacy baseline left out (the import rebuilds it). */
export function withoutBaseline(close: MonthClose): MonthClose {
  return close.month in close.lateChangesIn
    ? withBaseline(close, undefined)
    : close;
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
    ...frozenFrom(ctx.closes, ctx.log),
    ...derived,
  ]);
}
