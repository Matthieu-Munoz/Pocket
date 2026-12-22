// Pending transfers (the service `transfers.ts`, as commands; Task L2): the
// rest of a pending transfer's life after `transaction.upsert` (a potRepay)
// or the close (a leftover) created it.
//
// - _C’est fait_ writes the `transfer` transaction (through the upsert rule,
//   the client's id when given) and sets `doneAt` and
//   `transferTransactionId`. A done row answers the stored pair and writes
//   nothing; a deleted or unknown one is `not_found`. Undoing it is deleting
//   that transfer: the upsert rule reopens the row.
// - Only an undone row is edited or deleted (`conflict` otherwise). A
//   `potRepay`'s amount stays within 1 … min(its expense, what its pot has
//   besides it); another kind drawing on a pot within what the pot has
//   besides it; above, `invalid` with _La poche [nom] contient [montant]._
//   Deleting a `potRepay` clears its expense's `paidFromPotId` (the expense
//   counts in the month whole); restoring puts both back, re-checked.
// - A `potRepay` edited, deleted or restored changes what its expense counts
//   for: in a closed month that is a late change (derived), with the note
//   `closedMonth`; a delete or restore also logs an `edited` record there.
import { ERROR_MESSAGES, VALIDATION_MESSAGES } from "../api/errors";
import type { Cents, Id } from "../domain/primitives";
import type { PendingTransfer } from "../domain/transfers";
import { countedMonthOf } from "../engine/account-months";
import { settlementId } from "../local/ids";
import type { LocalState } from "../local/types";
import { potOverdrawnError } from "../ui/accounts";
import { closedMonthEditWrites } from "./closed-edits";
import {
  isMonthClosedIn,
  ledgerCalendar,
  ledgerPendingTransfers,
  transactionRowOf,
} from "./late-changes";
import {
  LedgerWrites,
  ledgerOutcome,
  ledgerWithWrites,
  potAvailableIn,
  ledgerRefuse as refuse,
  rowWrite,
  transactionOf,
  upsertTransactionIn,
} from "./transactions";
import type { CommandContext, CommandHandlers, Note } from "./types";

type TxRow = NonNullable<ReturnType<typeof transactionRowOf>>;

/** The row, deleted or not; `not_found` when unknown. */
function pendingRow(state: LocalState, id: Id): PendingTransfer {
  const row = ledgerPendingTransfers(state).find((p) => p.id === id);
  if (!row) throw refuse.notFound();
  return row;
}

/** A potRepay changed: `closedMonth` when its expense counts for a closed month. */
function expenseNotes(state: LocalState, expense: TxRow | null): Note[] {
  if (!expense) return [];
  const calendar = ledgerCalendar(state);
  if (calendar.rules.length === 0) return [];
  const month = countedMonthOf(expense, calendar);
  return isMonthClosedIn(state, month) ? [{ code: "closedMonth", month }] : [];
}

/**
 * A `potRepay` deleted or restored: its expense's `paidFromPotId` set, and
 * the closed-month log's `edited` record if its month is closed (the shared
 * rule, as for any write of the expense).
 */
function setPaidFrom(
  state: LocalState,
  expense: TxRow,
  paidFromPotId: Id | null,
  writes: LedgerWrites,
  ctx: CommandContext,
): void {
  if (expense.paidFromPotId === paidFromPotId) return;
  const updated = { ...expense, paidFromPotId, updatedAt: ctx.now };
  writes.put(
    rowWrite("transaction", updated),
    ...closedMonthEditWrites(state, expense, updated, ctx),
  );
}

/**
 * The most a pending transfer can be: what its pot has besides it, and for a
 * `potRepay` never more than its expense. Null when it draws on no pot.
 */
function ceilingOf(
  state: LocalState,
  row: PendingTransfer,
  expenseAmount: Cents | null,
): { ceiling: number; available: Cents; potName: string } | null {
  const pot = row.fromPotId === null ? null : state.get("pot", row.fromPotId);
  if (!pot) return null;
  const available = potAvailableIn(state, pot, [row.id]);
  const ceiling =
    expenseAmount === null ? available : Math.min(expenseAmount, available);
  return { ceiling, available, potName: pot.name };
}

/** The potRepay's expense, deleted or not; null for another kind or one gone. */
function expenseOf(state: LocalState, row: PendingTransfer): TxRow | null {
  return row.kind === "potRepay" && row.sourceTransactionId !== null
    ? transactionRowOf(state.record("transaction", row.sourceTransactionId))
    : null;
}

export const transferCommands: CommandHandlers<
  "transfer.done" | "transfer.update" | "transfer.delete" | "transfer.restore"
> = {
  "transfer.done": (state, { id, body }, ctx) =>
    ledgerOutcome(() => {
      const row = pendingRow(state, id);
      if (row.deletedAt !== null) throw refuse.notFound();
      if (row.doneAt !== null) {
        const transfer =
          row.transferTransactionId === null
            ? null
            : transactionRowOf(
                state.record("transaction", row.transferTransactionId),
              );
        if (!transfer) throw refuse.notFound();
        return {
          writes: [],
          result: {
            pendingTransfer: row,
            transaction: transactionOf(state, transfer),
          },
          notes: [],
        };
      }
      if (body.date > ctx.today) {
        throw refuse.invalid(VALIDATION_MESSAGES.futureDate);
      }
      // A client id naming another transaction (not this row's undone
      // transfer) would overwrite it.
      const operationId = settlementId(id, row.transferTransactionId);
      const transactionId = body.transactionId ?? operationId;
      const existing = transactionRowOf(
        state.record("transaction", transactionId),
      );
      if (existing && existing.id !== row.transferTransactionId) {
        throw refuse.conflict(ERROR_MESSAGES.invalid);
      }
      const upsert = upsertTransactionIn(
        state,
        transactionId,
        {
          type: "transfer",
          // Custom transaction ids still identify the same confirmation
          // when a different device later resizes the reservation.
          clientOpId: operationId,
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
        ctx,
      );
      const pendingTransfer: PendingTransfer = {
        ...row,
        doneAt: ctx.now,
        transferTransactionId: transactionId,
        updatedAt: ctx.now,
      };
      upsert.writes.put(rowWrite("pendingTransfer", pendingTransfer));
      return {
        writes: upsert.writes.list(),
        result: { pendingTransfer, transaction: upsert.response.transaction },
        notes: upsert.notes,
      };
    }),

  "transfer.update": (state, { id, body }, ctx) =>
    ledgerOutcome(() => {
      const row = pendingRow(state, id);
      if (row.deletedAt !== null) throw refuse.notFound();
      if (row.doneAt !== null) throw refuse.conflict(ERROR_MESSAGES.invalid);
      if (body.amount === row.amount) {
        return { writes: [], result: { pendingTransfer: row }, notes: [] };
      }
      const expense = expenseOf(state, row);
      const bound = ceilingOf(state, row, expense?.amount ?? null);
      if (bound && body.amount > bound.ceiling) {
        throw refuse.invalid(potOverdrawnError(bound.potName, bound.available));
      }
      const pendingTransfer = {
        ...row,
        amount: body.amount,
        updatedAt: ctx.now,
      };
      return {
        writes: [rowWrite("pendingTransfer", pendingTransfer)],
        result: { pendingTransfer },
        notes: expenseNotes(state, expense),
      };
    }),

  "transfer.delete": (state, { id }, ctx) =>
    ledgerOutcome(() => {
      const row = pendingRow(state, id);
      if (row.deletedAt !== null) {
        return { writes: [], result: { pendingTransfer: row }, notes: [] };
      }
      if (row.doneAt !== null) throw refuse.conflict(ERROR_MESSAGES.invalid);
      const pendingTransfer = {
        ...row,
        deletedAt: ctx.now,
        updatedAt: ctx.now,
      };
      const writes = new LedgerWrites();
      writes.put(rowWrite("pendingTransfer", pendingTransfer));
      const expense = expenseOf(state, row);
      if (expense) setPaidFrom(state, expense, null, writes, ctx);
      return {
        writes: writes.list(),
        result: { pendingTransfer },
        notes: expenseNotes(state, expense),
      };
    }),

  "transfer.restore": (state, { id }, ctx) =>
    ledgerOutcome(() => {
      const row = pendingRow(state, id);
      if (row.deletedAt === null) {
        return { writes: [], result: { pendingTransfer: row }, notes: [] };
      }
      const expense = expenseOf(state, row);
      if (row.kind === "potRepay") {
        if (!expense || expense.deletedAt !== null) throw refuse.notFound();
        if (
          expense.type !== "expense" ||
          expense.accountId !== row.toAccountId ||
          expense.beforePocket
        ) {
          throw refuse.conflict(ERROR_MESSAGES.invalid);
        }
        const other = ledgerPendingTransfers(state).some(
          (p) =>
            p.id !== row.id &&
            p.kind === "potRepay" &&
            p.sourceTransactionId === expense.id &&
            p.deletedAt === null,
        );
        if (other) throw refuse.conflict(ERROR_MESSAGES.invalid);
      }
      const bound = ceilingOf(state, row, expense?.amount ?? null);
      const amount = bound ? Math.min(row.amount, bound.ceiling) : row.amount;
      if (bound && amount <= 0) {
        throw refuse.invalid(potOverdrawnError(bound.potName, bound.available));
      }
      const pendingTransfer = {
        ...row,
        deletedAt: null,
        amount,
        updatedAt: ctx.now,
      };
      const writes = new LedgerWrites();
      writes.put(rowWrite("pendingTransfer", pendingTransfer));
      if (expense && row.kind === "potRepay") {
        setPaidFrom(state, expense, row.fromPotId, writes, ctx);
      }
      return {
        writes: writes.list(),
        result: { pendingTransfer },
        notes: expenseNotes(
          ledgerWithWrites(state, writes.list(), ctx),
          expense,
        ),
      };
    }),
};
