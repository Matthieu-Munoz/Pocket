// What screens read: the cached bootstrap with the queue applied on top
// (patterns.md § Offline and sync, Optimistic figures). Pure.
//
// Balances: the bootstrap's are the server's, computed over the account's
// whole history; the cache holds only 13 months of it. So the phone moves the
// server's figure by what the queue changes, `f(merged) − f(cached)` with the
// engine's own `accountBalance` / `loanRemaining` / `potBalance`: the starting
// balance and the older history cancel out, and the result is what the server
// will answer once the queue is sent.
//
// Due items (plan 2026-12-09, Decisions): a queued `due.validate` adds the
// transaction the server writes for it, and a queued `due.skip` sets the
// month's override to 0, so Home's figures move offline as they will online.
//
// Pots (Phase 4 plan, Decisions: What a pot payment writes, C’est fait,
// Undoing C’est fait): the phone writes the same pending transfers the server
// does, in queue order. A pot-paid expense has one `potRepay` for what its pot
// covers (`spendFromPot` on the pot's available amount, leaving out its own
// repay), named by the upsert's `pendingTransferId`; none when the pot covers
// nothing (the row is then not paid from it). An edit moves that row; clearing
// the pot or deleting the expense soft-deletes it while undone, and a restore
// brings back what was deleted with it. A `transfer.done` adds the transfer and
// marks its row done; deleting that transfer reopens the row, restoring it
// closes the row again.
import {
  type Account,
  accountBalance,
  type BootstrapResponse,
  type Cents,
  countedMonthOf,
  type DueValidateRequest,
  type Id,
  type IsoDate,
  type Line,
  type LineOverride,
  loanRemaining,
  type MonthKey,
  type PendingTransfer,
  type PendingTransferDone,
  type Pot,
  type PotWithBalance,
  potAvailable,
  potBalance,
  spendFromPot,
  type Transaction,
  type TransactionUpsert,
  weekOf,
} from "@pocket/shared";
import { countedBefore, withLateChanges } from "./close";
import { type QueuedOp, type QueueState, txIdOf } from "./queue";

export type Delivery = "sent" | "queued" | "failed";

export type LocalData = BootstrapResponse & {
  /** Overrides with the queued skips applied (an override of 0 for the line and month). */
  overrides: LineOverride[];
  /** Transactions with the queue applied (queued creates and edits in, queued deletes marked deletedAt). */
  transactions: Transaction[];
  /**
   * Pending transfers with the queue applied: a queued pot payment's
   * `potRepay`, rows done by a queued _C’est fait_ or reopened by deleting
   * its transfer, rows soft-deleted with their expense.
   */
  pendingTransfers: PendingTransfer[];
  /** Every transaction's delivery state: on the server, still queued, or rejected. */
  delivery: Record<Id, Delivery>;
  /** Rejected operations by transaction: the op and the server's reason. */
  failures: Record<Id, { opId: Id; reason: string }>;
  /**
   * Rows a queued edit moved to another budget month: the month their
   * server version counts for (close.ts, `countedBefore`). Activity's
   * _Ajoutée après clôture_ reads it. Absent on data built without the queue.
   */
  countedBefore?: Record<Id, MonthKey>;
  /**
   * Rows moved out of a closed month after its close, by id: those months
   * (the server's closed-month edit log, `movedOut`). Activity's _Ajoutée
   * après clôture_ still lists them there, for good (Phase 6 plan, Decisions).
   */
  movedOut?: Record<Id, MonthKey[]>;
};

/** The engine's balance functions (injected by tests). */
export type BalanceEngine = {
  accountBalance(account: Account, txs: Transaction[]): number;
  potBalance(
    pot: Pot,
    txs: Transaction[],
    pending: PendingTransfer[],
    startingDate: IsoDate,
  ): { balance: number; owedBack: number };
  loanRemaining(loan: Account, txs: Transaction[], lines: Line[]): number;
};

/** The engine's own balance functions: what the store uses unless a test injects others. */
export const ENGINE: BalanceEngine = {
  accountBalance,
  potBalance,
  loanRemaining,
};

/**
 * The month a row placed by its date counts for, on its line's or account's
 * calendar (`countedMonthOf`). Before setup has chosen a start day
 * (no rules: the server refuses the write with _Choisis d’abord le jour de
 * début du mois_), its calendar month, so the queued row still shows.
 */
function countsForOf(
  row: { date: IsoDate; lineId: Id | null; accountId: Id },
  b: BootstrapResponse,
): MonthKey {
  return b.rules.length > 0
    ? countedMonthOf({ ...row, countsFor: null }, b)
    : (row.date.slice(0, 7) as MonthKey);
}

/** The transaction as the server stores an upsert (decisions: counts-for stored resolved). */
function upserted(
  existing: Transaction | undefined,
  id: Id,
  body: TransactionUpsert,
  queued: QueuedOp,
  b: BootstrapResponse,
): Transaction {
  const { clientOpId: _ignored, pendingTransferId: _repay, ...fields } = body;
  return {
    id,
    createdAt: existing?.createdAt ?? queued.queuedAt,
    updatedAt: queued.queuedAt,
    ...fields,
    countsFor: fields.countsFor ?? countsForOf(fields, b),
    // A body queued before the owner round has neither key (no zod parse here).
    name: fields.name ?? null,
    emoji: fields.emoji ?? null,
    beforePocket: existing?.beforePocket ?? false,
    source: existing?.source ?? "manual",
    occurrenceMonth: existing?.occurrenceMonth ?? null,
    deletedAt: null,
    clientOpId: queued.op.opId,
  };
}

/**
 * The transaction the server writes for a validated due item: `source: "due"`,
 * counting for the item's month; an expense for a bill, income for income, a
 * transfer into the line's pot for savings. Null when the line isn't in the
 * cache (the server decides).
 */
function validated(
  id: Id,
  body: DueValidateRequest,
  queued: QueuedOp,
  b: BootstrapResponse,
): Transaction | null {
  const line = b.lines.find((l) => l.id === body.lineId);
  if (!line) return null;
  const savings = line.kind === "savings";
  const pot = savings ? b.pots.find((p) => p.id === line.potId) : undefined;
  // A pot-paid bill is paid from its pot, as the server writes it (an
  // archived or unknown pot: a plain bill); settleRepay adds the repay.
  const fromPot =
    line.kind === "bill" && line.paidFromPotId !== null
      ? b.pots.find((p) => p.id === line.paidFromPotId && p.archivedAt === null)
      : undefined;
  return {
    id,
    createdAt: queued.queuedAt,
    updatedAt: queued.queuedAt,
    type: line.kind === "income" ? "income" : savings ? "transfer" : "expense",
    amount: body.amount,
    date: body.date,
    countsFor: body.month,
    accountId: body.accountId,
    potId: null,
    toAccountId: pot?.accountId ?? null,
    toPotId: savings ? line.potId : null,
    lineId: line.id,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: fromPot?.id ?? null,
    tags: [],
    beforePocket: false,
    source: "due",
    occurrenceMonth: body.month,
    deletedAt: null,
    clientOpId: queued.op.opId,
  };
}

/** The transfer _C’est fait_ writes for a pending transfer (Phase 4 plan, Decisions). */
function doneTransfer(
  id: Id,
  p: PendingTransfer,
  body: PendingTransferDone,
  queued: QueuedOp,
  b: BootstrapResponse,
): Transaction {
  return {
    id,
    createdAt: queued.queuedAt,
    updatedAt: queued.queuedAt,
    type: "transfer",
    amount: p.amount,
    date: body.date,
    countsFor: countsForOf(
      { date: body.date, lineId: null, accountId: p.fromAccountId },
      b,
    ),
    accountId: p.fromAccountId,
    potId: p.fromPotId,
    toAccountId: p.toAccountId,
    toPotId: p.toPotId,
    lineId: null,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: queued.op.opId,
  };
}

/** The transactions and pending transfers as the queue builds them, op after op. */
type Working = {
  txs: Map<Id, Transaction>;
  pending: Map<Id, PendingTransfer>;
};

type Pots = {
  /** What the pot can still cover now, leaving out the repay of transaction `except`. */
  available(potId: Id, except: Id, w: Working): Cents;
};

const repaysOf = (w: Working, txId: Id): PendingTransfer[] =>
  [...w.pending.values()].filter(
    (p) => p.kind === "potRepay" && p.sourceTransactionId === txId,
  );

/**
 * After an upsert: the expense's `potRepay` as the server leaves it. A done
 * repay stays as it is (its pot can't change; the server refuses that). The
 * row that comes back has `paidFromPotId` cleared when the pot covers
 * nothing, as the server stores it.
 */
function settleRepay(
  w: Working,
  tx: Transaction,
  repayId: Id,
  at: string,
  b: BootstrapResponse,
  pots: Pots,
): Transaction {
  const live = repaysOf(w, tx.id).filter((p) => p.deletedAt === null);
  if (live.some((p) => p.doneAt !== null)) return tx;
  const open = live[0];
  const potId = tx.type === "expense" ? tx.paidFromPotId : null;
  const pot = potId === null ? undefined : b.pots.find((p) => p.id === potId);
  // A pot the phone doesn't know: the server decides.
  if (potId !== null && !pot) return tx;
  const covered = pot
    ? spendFromPot(pots.available(pot.id, tx.id, w), tx.amount as Cents).fromPot
    : 0;
  if (!pot || covered === 0) {
    if (open) w.pending.set(open.id, { ...open, deletedAt: at, updatedAt: at });
    return pot ? { ...tx, paidFromPotId: null } : tx;
  }
  const id = open?.id ?? repayId;
  w.pending.set(id, {
    id,
    createdAt: open?.createdAt ?? at,
    updatedAt: at,
    kind: "potRepay",
    fromAccountId: pot.accountId,
    fromPotId: pot.id,
    toAccountId: tx.accountId,
    toPotId: null,
    amount: covered,
    sourceTransactionId: tx.id,
    sourceMonth: tx.countsFor,
    doneAt: null,
    transferTransactionId: null,
    deletedAt: null,
  });
  return tx;
}

/** A delete: the row, its undone repay (same `deletedAt`), and the pending row its transfer had done reopens. */
function deleteTx(w: Working, id: Id, at: string): void {
  const existing = w.txs.get(id);
  if (!existing || existing.deletedAt) return;
  w.txs.set(id, { ...existing, deletedAt: at });
  for (const p of w.pending.values()) {
    const ownRepay =
      p.kind === "potRepay" &&
      p.sourceTransactionId === id &&
      p.doneAt === null &&
      p.deletedAt === null;
    if (ownRepay) w.pending.set(p.id, { ...p, deletedAt: at, updatedAt: at });
    else if (p.transferTransactionId === id && p.doneAt !== null)
      w.pending.set(p.id, { ...p, doneAt: null, updatedAt: at });
  }
}

/**
 * A restore: the repays deleted with the row come back, re-checked against
 * what their pot has now (none left: the row is no longer paid from it), and
 * the pending row its transfer had done is done again.
 */
function restoreTx(w: Working, id: Id, at: string, pots: Pots): void {
  const existing = w.txs.get(id);
  if (!existing?.deletedAt) return;
  const was = existing.deletedAt;
  let tx: Transaction = { ...existing, deletedAt: null };
  for (const p of repaysOf(w, id)) {
    if (p.deletedAt !== was || p.doneAt !== null || p.fromPotId === null)
      continue;
    const amount = Math.min(
      p.amount,
      tx.amount,
      Math.max(pots.available(p.fromPotId, id, w), 0),
    ) as Cents;
    if (amount > 0)
      w.pending.set(p.id, { ...p, amount, deletedAt: null, updatedAt: at });
    else tx = { ...tx, paidFromPotId: null };
  }
  w.txs.set(id, tx);
  for (const p of w.pending.values()) {
    if (
      p.transferTransactionId === id &&
      p.doneAt === null &&
      p.deletedAt === null
    )
      w.pending.set(p.id, { ...p, doneAt: at, updatedAt: at });
  }
}

function apply(
  w: Working,
  queued: QueuedOp,
  b: BootstrapResponse,
  pots: Pots,
): void {
  const { op } = queued;
  const id = txIdOf(op);
  if (!id) return;
  const at = queued.queuedAt;
  const existing = w.txs.get(id);
  if (op.kind === "due.validate") {
    // Already there: the server answers the stored row for a second validate.
    const tx = existing ? null : validated(id, op.body, queued, b);
    const repayId = op.body.pendingTransferId ?? op.opId;
    if (tx) w.txs.set(id, settleRepay(w, tx, repayId, at, b, pots));
  } else if (op.kind === "transfer.done") {
    // Deleted or unknown: the server refuses. Done: it answers the stored pair.
    const p = w.pending.get(op.id);
    if (!p || p.deletedAt !== null || p.doneAt !== null) return;
    if (!existing) w.txs.set(id, doneTransfer(id, p, op.body, queued, b));
    w.pending.set(p.id, {
      ...p,
      doneAt: at,
      transferTransactionId: id,
      updatedAt: at,
    });
  } else if (op.kind === "tx.upsert") {
    const tx = upserted(existing, id, op.body, queued, b);
    const repayId = op.body.pendingTransferId ?? op.opId;
    w.txs.set(id, settleRepay(w, tx, repayId, at, b, pots));
  } else if (op.kind === "tx.delete") {
    deleteTx(w, id, at);
  } else if (op.kind === "tx.restore") {
    restoreTx(w, id, at, pots);
  }
}

/**
 * The overrides with the queued skips (sent, then pending) applied: 0 for the
 * line and month. A skip failed by server errors still counts, as a failed
 * transaction still shows: it is the person's choice, the sync status says
 * _failed_ and the sheet's _Réessayer_ sends it again (`retryUnattached`).
 * One the server refused has left the queue (the item is due again).
 */
function skipped(b: BootstrapResponse, queue: QueueState): LineOverride[] {
  let overrides = b.overrides;
  for (const queued of [...queue.sent, ...queue.pending]) {
    const { op } = queued;
    if (op.kind !== "due.skip") continue;
    const { lineId, month } = op.body;
    const at = overrides.findIndex(
      (o) => o.lineId === lineId && o.month === month,
    );
    const before = overrides[at];
    const next: LineOverride = before
      ? { ...before, amount: 0, updatedAt: queued.queuedAt }
      : {
          id: op.opId,
          createdAt: queued.queuedAt,
          updatedAt: queued.queuedAt,
          lineId,
          month,
          amount: 0,
        };
    overrides =
      at >= 0
        ? overrides.map((o, i) => (i === at ? next : o))
        : [...overrides, next];
  }
  return overrides;
}

/**
 * The check-ins and the settings with the queued habits (sent, then
 * pending) applied: a `checkIn.done` is the week's check-in done when it was
 * queued (a week the server has done keeps its first `doneAt`), a
 * `settings.reminders` sets its fields. One failed by server errors still
 * counts, as a skip does; one the server refused has left the queue.
 */
function withHabits(
  b: BootstrapResponse,
  queue: QueueState,
): Pick<BootstrapResponse, "checkIns" | "settings"> {
  let checkIns = b.checkIns;
  let reminders = b.settings.reminders;
  for (const queued of [...queue.sent, ...queue.pending]) {
    const { op } = queued;
    if (op.kind === "checkIn.done") {
      const week = weekOf(op.body.week).start;
      if (checkIns.some((c) => c.week === week)) continue;
      const at = queued.queuedAt;
      checkIns = [
        ...checkIns,
        { id: op.opId, createdAt: at, updatedAt: at, week, doneAt: at },
      ];
    } else if (op.kind === "settings.reminders") {
      const set = Object.fromEntries(
        Object.entries(op.body).filter(([, v]) => v !== undefined),
      );
      reminders = { ...reminders, ...set };
    }
  }
  const settings =
    reminders === b.settings.reminders
      ? b.settings
      : { ...b.settings, reminders };
  return { checkIns, settings };
}

/** The closed months each row was moved out of after their close (`movedOut` in the edit log). */
function movedOutOf(b: BootstrapResponse): Record<Id, MonthKey[]> {
  const out: Record<Id, MonthKey[]> = {};
  for (const edit of b.closedMonthEdits) {
    if (edit.kind !== "movedOut" || edit.transactionId === null) continue;
    const months = out[edit.transactionId] ?? [];
    if (!months.includes(edit.month)) months.push(edit.month);
    out[edit.transactionId] = months;
  }
  return out;
}

/**
 * `today` (the phone's) gives the open month a queued op's late change is
 * carried into (close.ts, `withLateChanges`).
 */
export function applyQueue(
  bootstrap: BootstrapResponse,
  queue: QueueState,
  engine: BalanceEngine = ENGINE,
  today: IsoDate = bootstrap.today,
): LocalData {
  const w: Working = {
    txs: new Map(bootstrap.transactions.map((t) => [t.id, t])),
    pending: new Map(bootstrap.pendingTransfers.map((p) => [p.id, p])),
  };
  const delivery: Record<Id, Delivery> = {};
  for (const t of bootstrap.transactions) delivery[t.id] = "sent";
  const failures: LocalData["failures"] = {};

  const starts = new Map(bootstrap.accounts.map((a) => [a.id, a.startingDate]));
  const cachedPots = new Map<Id, { balance: number; owedBack: number }>();
  /** The engine's figures for the cached rows (the server's balance is for those). */
  const cachedOf = (pot: Pot, start: IsoDate) => {
    let found = cachedPots.get(pot.id);
    if (!found) {
      found = engine.potBalance(
        pot,
        bootstrap.transactions,
        bootstrap.pendingTransfers,
        start,
      );
      cachedPots.set(pot.id, found);
    }
    return found;
  };
  /** The pot's balance and owed back with these rows: the server's, moved by what they change. */
  const moved = (
    pot: PotWithBalance,
    txs: Transaction[],
    pending: PendingTransfer[],
  ): PotWithBalance => {
    const start = starts.get(pot.accountId);
    if (start === undefined) return pot;
    const now = engine.potBalance(pot, txs, pending, start);
    const before = cachedOf(pot, start);
    const balance = now.balance - before.balance;
    const owedBack = now.owedBack - before.owedBack;
    return balance === 0 && owedBack === 0
      ? pot
      : {
          ...pot,
          balance: pot.balance + balance,
          owedBack: pot.owedBack + owedBack,
        };
  };
  const pots: Pots = {
    available(potId, except, at) {
      const pot = bootstrap.pots.find((p) => p.id === potId);
      if (!pot) return 0 as Cents;
      const others = [...at.pending.values()].filter(
        (p) => !(p.kind === "potRepay" && p.sourceTransactionId === except),
      );
      return potAvailable(moved(pot, [...at.txs.values()], others));
    },
  };

  for (const queued of queue.sent) {
    apply(w, queued, bootstrap, pots);
    const id = txIdOf(queued.op);
    if (id) delivery[id] = "sent";
  }
  for (const queued of queue.pending) {
    apply(w, queued, bootstrap, pots);
    const id = txIdOf(queued.op);
    if (!id) continue;
    if (queued.failure !== null) {
      delivery[id] = "failed";
      failures[id] ??= { opId: queued.op.opId, reason: queued.failure };
    } else if (delivery[id] !== "failed") {
      delivery[id] = "queued";
    }
  }
  if (queue.parked) {
    const { id, at, ops } = queue.parked;
    for (const queued of ops) apply(w, queued, bootstrap, pots);
    deleteTx(w, id, at);
    // A create that never left the phone, deleted: nothing is queued for it
    // (no delivery). One the server may have keeps its delete's delivery.
  }

  const transactions = [...w.txs.values()];
  const pendingTransfers = [...w.pending.values()];
  const overrides = skipped(bootstrap, queue);
  const changed =
    queue.pending.length > 0 || queue.sent.length > 0 || queue.parked !== null;
  const movedOut = movedOutOf(bootstrap);
  if (!changed) {
    return {
      ...bootstrap,
      overrides,
      transactions,
      pendingTransfers,
      delivery,
      failures,
      movedOut,
    };
  }

  const cached = bootstrap.transactions;
  const accounts = bootstrap.accounts.map((account) => {
    const delta =
      account.kind === "loan"
        ? engine.loanRemaining(account, transactions, bootstrap.lines) -
          engine.loanRemaining(account, cached, bootstrap.lines)
        : engine.accountBalance(account, transactions) -
          engine.accountBalance(account, cached);
    return delta === 0
      ? account
      : { ...account, balance: account.balance + delta };
  });
  const potsNow = bootstrap.pots.map((pot) =>
    moved(pot, transactions, pendingTransfers),
  );

  const local: LocalData = {
    ...bootstrap,
    accounts,
    pots: potsNow,
    overrides,
    transactions,
    pendingTransfers,
    delivery,
    failures,
    ...withHabits(bootstrap, queue),
    movedOut,
  };
  return {
    ...local,
    carried: withLateChanges(bootstrap, local, today),
    countedBefore: countedBefore(bootstrap, local),
  };
}
