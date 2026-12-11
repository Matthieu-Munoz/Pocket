// Pending transfers (roadmap §2.4 transfers; phase 4 plan, Decisions: C’est
// fait, undoing it, editing and deleting): the rest of a pending transfer's
// life after the transactions service created it.
//
// - `GET transfers/pending`: live and undone, oldest first.
// - _C’est fait_ writes the `transfer` transaction (through the transactions
//   service, the client's id when given) and sets `doneAt` and
//   `transferTransactionId`. A done row answers the stored pair (a replay, or
//   another device's click); a deleted one is a 404. Undoing it is deleting
//   that transfer: the transactions service reopens the row.
// - Only an undone row is edited or deleted (409 otherwise). A `potRepay`'s
//   amount stays within 1 … min(its expense, what its pot has besides it);
//   another kind drawing on a pot within what the pot has besides it; above,
//   400 with _La poche [nom] contient [montant]._ Deleting a `potRepay`
//   clears its expense's `paidFromPotId` (the expense counts in the month
//   whole); restoring puts both back, re-checked against the pot.
// - A `potRepay` edited, deleted or restored changes what its expense counts
//   for: an expense in a closed month carries the late change into today's
//   month (Phase 5, `carryLateChanges`). A delete or restore, which changes
//   the expense's `paidFromPotId`, also logs an `edited` row for a closed
//   month (Phase 6, the closed-month edit log). _C’est fait_ does both
//   through the transactions service.
// - Locks in the transactions service's order: pots, then the transaction row
//   (the expense's, or the transfer _C’est fait_ writes), then the pending row.
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  type Cents,
  ERROR_MESSAGES,
  formatMoney,
  type Id,
  type IsoDate,
  type MonthKey,
  newId,
  type PendingTransfer,
  type PendingTransferDone,
  type PendingTransferPatch,
  type PendingTransferResponse,
  pendingTransferDoneSchema,
  pendingTransferPatchSchema,
  type TransferDoneResponse,
  type TransfersPendingResponse,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import {
  conflict,
  type DbOrTx,
  invalid,
  notFound,
  nowIso,
  validate,
} from "@/server/api";
import { serverToday } from "@/server/today";
import { carryLateChanges } from "./close";
import { logClosedMonthEdits } from "./closed-month-edits";
import { requireRules } from "./settings";
import {
  availableIn,
  countedMonth,
  getTransaction,
  lockPots,
  type PotRow,
  upsertTransaction,
} from "./transactions";

const { pendingTransfers, transactions } = schema;

type TransactionRow = typeof transactions.$inferSelect;

/**
 * _La poche Voyage contient 1 620,00 €._ (09-content § Pots: pot transfer
 * above available). The same sentence as `potOverdrawnError` (lane
 * pots-shared), written here until that helper is on this branch.
 */
export function potOverdrawnMessage(potName: string, available: Cents): string {
  return `La poche ${potName} contient ${formatMoney(Math.max(available, 0), { centsMode: "always" })}.`;
}

/** The row as stored now, without a lock (to know which locks to take). */
async function peek(db: DbOrTx, id: Id): Promise<PendingTransfer | undefined> {
  const [row] = await db
    .select()
    .from(pendingTransfers)
    .where(sql`${pendingTransfers.id} = ${id}`);
  return row;
}

async function lockPending(db: DbOrTx, id: Id): Promise<PendingTransfer> {
  const [row] = await db
    .select()
    .from(pendingTransfers)
    .where(sql`${pendingTransfers.id} = ${id}`)
    .for("update");
  if (!row) throw notFound();
  return row;
}

async function setPending(
  db: DbOrTx,
  id: Id,
  set: Partial<
    Pick<PendingTransfer, "amount" | "deletedAt" | "doneAt"> & {
      transferTransactionId: Id | null;
    }
  >,
): Promise<PendingTransfer> {
  const [row] = await db
    .update(pendingTransfers)
    .set(set)
    .where(sql`${pendingTransfers.id} = ${id}`)
    .returning();
  if (!row) throw notFound();
  return row;
}

/** A transaction's row (a pot-paid expense, a transfer), locked; null when it is gone. */
async function lockTransaction(db: DbOrTx, id: Id | null) {
  if (id === null) return null;
  const [row] = await db
    .select()
    .from(transactions)
    .where(sql`${transactions.id} = ${id}`)
    .for("update");
  return row ?? null;
}

/** A potRepay changed: its expense's month carries its late change if closed. */
async function carryForExpense(
  tx: DbOrTx,
  expense: { countsFor: MonthKey | null; date: IsoDate } | null,
  today: IsoDate | undefined,
): Promise<void> {
  if (!expense) return;
  const rules = await requireRules(tx);
  await carryLateChanges(
    tx,
    [countedMonth(expense, rules)],
    today ?? serverToday(),
  );
}

/**
 * A `potRepay` deleted or restored: its expense's `paidFromPotId` set, its
 * month's late change carried, and the closed-month log's `edited` row if
 * that month is closed (the shared rule, as for any write of the expense).
 */
async function setPaidFrom(
  tx: DbOrTx,
  expense: TransactionRow,
  paidFromPotId: Id | null,
  today: IsoDate | undefined,
): Promise<void> {
  const [updated] = await tx
    .update(transactions)
    .set({ paidFromPotId })
    .where(sql`${transactions.id} = ${expense.id}`)
    .returning();
  await carryForExpense(tx, expense, today);
  await logClosedMonthEdits(
    tx,
    expense,
    updated ?? null,
    await requireRules(tx),
  );
}

/** GET transfers/pending: live and undone, oldest first. */
export async function listPendingTransfers(
  db: DbOrTx,
): Promise<TransfersPendingResponse> {
  const transfers = await db
    .select()
    .from(pendingTransfers)
    .where(
      sql`${pendingTransfers.doneAt} is null and ${pendingTransfers.deletedAt} is null`,
    )
    .orderBy(pendingTransfers.createdAt, pendingTransfers.id);
  return { transfers };
}

/**
 * Every pending transfer as stored, done and deleted ones too, oldest first:
 * what a pot paid of each expense (`potCovered` counts done repays) and
 * whether an expense's repay is done (Add locks its pot then).
 */
export async function allPendingTransfers(
  db: DbOrTx,
): Promise<PendingTransfer[]> {
  return db
    .select()
    .from(pendingTransfers)
    .orderBy(pendingTransfers.createdAt, pendingTransfers.id);
}

/**
 * POST transfers/pending/:id/done (and the `transfer.done` sync kind). The
 * transfer is dated `body.date`, never after today. `created` says whether
 * this call wrote it (201) or found the row done (200).
 */
export async function putTransferDone(
  db: DbOrTx,
  id: Id,
  input: PendingTransferDone,
  opts: { today: IsoDate; clientOpId?: Id },
): Promise<{ response: TransferDoneResponse; created: boolean }> {
  const body = validate(pendingTransferDoneSchema, input);
  return db.transaction(async (tx) => {
    // The pot it moves money out of first: the transfer and the row's doneAt
    // change the pot's balance and its owed back at once, so a pot payment
    // reading both in turn must not see one without the other.
    const seen = await peek(tx, id);
    if (!seen) throw notFound();
    await lockPots(tx, [seen.fromPotId]);
    // Then the transaction row it writes, before the pending row: restoring
    // or deleting that transfer locks them in this order too, and a row
    // drawing on no pot (a `leftoverToPot`) has no pot lock to line them up.
    const transactionId = body.transactionId ?? newId();
    await lockTransaction(tx, transactionId);
    const row = await lockPending(tx, id);
    if (row.deletedAt !== null) throw notFound();
    if (row.doneAt !== null) {
      const transaction =
        row.transferTransactionId === null
          ? null
          : await getTransaction(tx, row.transferTransactionId);
      if (!transaction) throw notFound();
      return {
        response: { pendingTransfer: row, transaction },
        created: false,
      };
    }
    if (body.date > opts.today) throw invalid(VALIDATION_MESSAGES.futureDate);

    // A client id naming another transaction (not this row's undone transfer)
    // would overwrite it.
    const existing = await getTransaction(tx, transactionId);
    if (existing && existing.id !== row.transferTransactionId) {
      throw conflict(ERROR_MESSAGES.invalid);
    }
    const { transaction } = await upsertTransaction(
      tx,
      transactionId,
      {
        type: "transfer",
        amount: row.amount,
        date: body.date,
        countsFor: null,
        accountId: row.fromAccountId,
        potId: row.fromPotId,
        toAccountId: row.toAccountId,
        toPotId: row.toPotId,
        lineId: null,
        description: null,
        name: null,
        emoji: null,
        paidFromPotId: null,
        tags: [],
      },
      { today: opts.today, clientOpId: opts.clientOpId },
    );
    const pendingTransfer = await setPending(tx, id, {
      doneAt: nowIso(),
      transferTransactionId: transaction.id,
    });
    return { response: { pendingTransfer, transaction }, created: true };
  });
}

/** putTransferDone without the created flag (sync). */
export async function markTransferDone(
  db: DbOrTx,
  id: Id,
  body: PendingTransferDone,
  opts: { today: IsoDate; clientOpId?: Id },
): Promise<TransferDoneResponse> {
  return (await putTransferDone(db, id, body, opts)).response;
}

/**
 * The most a pending transfer can be: what its pot has besides it, and for a
 * `potRepay` never more than its expense. Null when nothing bounds it (no
 * pot drawn on). Run under the pot's lock.
 */
async function ceilingOf(
  tx: DbOrTx,
  row: PendingTransfer,
  pot: PotRow | undefined,
  expenseAmount: Cents | null,
): Promise<{ ceiling: number; available: Cents } | null> {
  if (!pot) return null;
  const available = await availableIn(tx, pot, [row.id]);
  const ceiling =
    expenseAmount === null ? available : Math.min(expenseAmount, available);
  return { ceiling, available };
}

/** PATCH transfers/pending/:id `{ amount }`: undone rows only. */
export async function updatePendingTransfer(
  db: DbOrTx,
  id: Id,
  input: PendingTransferPatch,
  opts: { today?: IsoDate } = {},
): Promise<PendingTransferResponse> {
  const body = validate(pendingTransferPatchSchema, input);
  return db.transaction(async (tx) => {
    const seen = await peek(tx, id);
    if (!seen) throw notFound();
    const pots = await lockPots(tx, [seen.fromPotId]);
    const row = await lockPending(tx, id);
    if (row.deletedAt !== null) throw notFound();
    if (row.doneAt !== null) throw conflict(ERROR_MESSAGES.invalid);
    if (body.amount === row.amount) return { pendingTransfer: row };

    const expense =
      row.kind === "potRepay" && row.sourceTransactionId !== null
        ? await getTransaction(tx, row.sourceTransactionId)
        : null;
    const pot = row.fromPotId === null ? undefined : pots.get(row.fromPotId);
    const bound = await ceilingOf(tx, row, pot, expense?.amount ?? null);
    if (bound && pot && body.amount > bound.ceiling) {
      throw invalid(potOverdrawnMessage(pot.name, bound.available));
    }
    const pendingTransfer = await setPending(tx, id, body);
    await carryForExpense(tx, expense, opts.today);
    return { pendingTransfer };
  });
}

/**
 * DELETE transfers/pending/:id: soft (`deletedAt`), undone rows only. A
 * `potRepay` takes its expense's `paidFromPotId` with it. Repeated: answers
 * the deleted row.
 */
export async function deletePendingTransfer(
  db: DbOrTx,
  id: Id,
  opts: { today?: IsoDate } = {},
): Promise<PendingTransferResponse> {
  return db.transaction(async (tx) => {
    const seen = await peek(tx, id);
    if (!seen) throw notFound();
    const expense =
      seen.kind === "potRepay"
        ? await lockTransaction(tx, seen.sourceTransactionId)
        : null;
    const row = await lockPending(tx, id);
    if (row.deletedAt !== null) return { pendingTransfer: row };
    if (row.doneAt !== null) throw conflict(ERROR_MESSAGES.invalid);
    const pendingTransfer = await setPending(tx, id, { deletedAt: nowIso() });
    if (expense && row.kind === "potRepay") {
      await setPaidFrom(tx, expense, null, opts.today);
    }
    return { pendingTransfer };
  });
}

/**
 * POST transfers/pending/:id/restore (the snackbar's undo): the row back,
 * its amount re-checked against what its pot has now; a `potRepay` puts its
 * expense's `paidFromPotId` back. 404 when its expense is gone; 409 when the
 * expense has another live repay meanwhile; 400 with the pot sentence when
 * the pot has nothing left.
 */
export async function restorePendingTransfer(
  db: DbOrTx,
  id: Id,
  opts: { today?: IsoDate } = {},
): Promise<PendingTransferResponse> {
  return db.transaction(async (tx) => {
    const seen = await peek(tx, id);
    if (!seen) throw notFound();
    const pots = await lockPots(tx, [seen.fromPotId]);
    const expense =
      seen.kind === "potRepay"
        ? await lockTransaction(tx, seen.sourceTransactionId)
        : null;
    const row = await lockPending(tx, id);
    if (row.deletedAt === null) return { pendingTransfer: row };

    if (row.kind === "potRepay") {
      if (!expense || expense.deletedAt !== null) throw notFound();
      const [other] = await tx
        .select({ id: pendingTransfers.id })
        .from(pendingTransfers)
        .where(
          sql`${pendingTransfers.sourceTransactionId} = ${expense.id} and ${pendingTransfers.kind} = 'potRepay' and ${pendingTransfers.deletedAt} is null`,
        );
      if (other) throw conflict(ERROR_MESSAGES.invalid);
    }
    const pot = row.fromPotId === null ? undefined : pots.get(row.fromPotId);
    const bound = await ceilingOf(tx, row, pot, expense?.amount ?? null);
    const amount = bound ? Math.min(row.amount, bound.ceiling) : row.amount;
    if (bound && pot && amount <= 0) {
      throw invalid(potOverdrawnMessage(pot.name, bound.available));
    }
    const pendingTransfer = await setPending(tx, id, {
      deletedAt: null,
      amount,
    });
    if (expense && row.kind === "potRepay") {
      await setPaidFrom(tx, expense, row.fromPotId, opts.today);
    }
    return { pendingTransfer };
  });
}
