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
import {
  type Account,
  accountBalance,
  type BootstrapResponse,
  budgetMonthOf,
  type DueValidateRequest,
  type Id,
  type IsoDate,
  type Line,
  type LineOverride,
  loanRemaining,
  type MonthKey,
  type PendingTransfer,
  type Pot,
  potBalance,
  type Transaction,
  type TransactionUpsert,
} from "@pocket/shared";
import { type QueuedOp, type QueueState, txIdOf } from "./queue";

export type Delivery = "sent" | "queued" | "failed";

export type LocalData = BootstrapResponse & {
  /** Overrides with the queued skips applied (an override of 0 for the line and month). */
  overrides: LineOverride[];
  /** Transactions with the queue applied (queued creates and edits in, queued deletes marked deletedAt). */
  transactions: Transaction[];
  /** Every transaction's delivery state: on the server, still queued, or rejected. */
  delivery: Record<Id, Delivery>;
  /** Rejected operations by transaction: the op and the server's reason. */
  failures: Record<Id, { opId: Id; reason: string }>;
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

const ENGINE: BalanceEngine = { accountBalance, potBalance, loanRemaining };

/**
 * The budget month a date counts for. Before setup has chosen a start day
 * (no rules: the server refuses the write with _Choisis d’abord le jour de
 * début du mois_), its calendar month, so the queued row still shows.
 */
function countsForOf(date: IsoDate, b: BootstrapResponse): MonthKey {
  return b.rules.length > 0
    ? budgetMonthOf(date, b.rules)
    : (date.slice(0, 7) as MonthKey);
}

/** The transaction as the server stores an upsert (decisions: counts-for stored resolved). */
function upserted(
  existing: Transaction | undefined,
  id: Id,
  body: TransactionUpsert,
  queued: QueuedOp,
  b: BootstrapResponse,
): Transaction {
  const { clientOpId: _ignored, ...fields } = body;
  return {
    id,
    createdAt: existing?.createdAt ?? queued.queuedAt,
    updatedAt: queued.queuedAt,
    ...fields,
    countsFor: fields.countsFor ?? countsForOf(fields.date, b),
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
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "due",
    occurrenceMonth: body.month,
    deletedAt: null,
    clientOpId: queued.op.opId,
  };
}

function apply(
  txs: Map<Id, Transaction>,
  queued: QueuedOp,
  b: BootstrapResponse,
): void {
  const { op } = queued;
  const id = txIdOf(op);
  if (!id) return;
  const existing = txs.get(id);
  if (op.kind === "due.validate") {
    // Already there: the server answers the stored row for a second validate.
    const tx = existing ? null : validated(id, op.body, queued, b);
    if (tx) txs.set(id, tx);
  } else if (op.kind === "tx.upsert") {
    txs.set(id, upserted(existing, id, op.body, queued, b));
  } else if (op.kind === "tx.delete" && existing && !existing.deletedAt) {
    txs.set(id, { ...existing, deletedAt: queued.queuedAt });
  } else if (op.kind === "tx.restore" && existing?.deletedAt) {
    txs.set(id, { ...existing, deletedAt: null });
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

export function applyQueue(
  bootstrap: BootstrapResponse,
  queue: QueueState,
  engine: BalanceEngine = ENGINE,
): LocalData {
  const txs = new Map(bootstrap.transactions.map((t) => [t.id, t]));
  const delivery: Record<Id, Delivery> = {};
  for (const t of bootstrap.transactions) delivery[t.id] = "sent";
  const failures: LocalData["failures"] = {};

  for (const queued of queue.sent) {
    apply(txs, queued, bootstrap);
    const id = txIdOf(queued.op);
    if (id) delivery[id] = "sent";
  }
  for (const queued of queue.pending) {
    apply(txs, queued, bootstrap);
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
    for (const queued of ops) apply(txs, queued, bootstrap);
    const parked = txs.get(id);
    if (parked) txs.set(id, { ...parked, deletedAt: at });
    // A create that never left the phone, deleted: nothing is queued for it
    // (no delivery). One the server may have keeps its delete's delivery.
  }

  const transactions = [...txs.values()];
  const overrides = skipped(bootstrap, queue);
  const changed =
    queue.pending.length > 0 || queue.sent.length > 0 || queue.parked !== null;
  if (!changed) {
    return { ...bootstrap, overrides, transactions, delivery, failures };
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
  const starts = new Map(bootstrap.accounts.map((a) => [a.id, a.startingDate]));
  const pots = bootstrap.pots.map((pot) => {
    const start = starts.get(pot.accountId);
    if (start === undefined) return pot;
    const now = engine.potBalance(
      pot,
      transactions,
      bootstrap.pendingTransfers,
      start,
    );
    const before = engine.potBalance(
      pot,
      cached,
      bootstrap.pendingTransfers,
      start,
    );
    const balance = now.balance - before.balance;
    const owedBack = now.owedBack - before.owedBack;
    return balance === 0 && owedBack === 0
      ? pot
      : {
          ...pot,
          balance: pot.balance + balance,
          owedBack: pot.owedBack + owedBack,
        };
  });

  return {
    ...bootstrap,
    accounts,
    pots,
    overrides,
    transactions,
    delivery,
    failures,
  };
}
