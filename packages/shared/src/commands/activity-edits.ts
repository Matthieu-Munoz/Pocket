// The Activity form writes through the same ledger rules as Add. A split
// plans both writes before either reaches the store. Undo checks the exact
// rows (including pending repayments) under that same serial queue.
import { CONFLICT_MESSAGES } from "../api/errors";
import { EXPENSE_NAME_MAX } from "../domain/messages";
import type { Cents, Id } from "../domain/primitives";
import {
  type Transaction,
  type TransactionUpsert,
  transactionUpsertSchema,
} from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { countedMonthOf, type RowContext } from "../engine/account-months";
import { isCounted } from "../engine/first-month";
import { potCovered } from "../engine/pots";
import { idFor } from "../local/ids";
import type { LocalState } from "../local/types";
import { potOverdrawnError } from "../ui/accounts";
import { ledgerCalendar, ledgerPendingTransfers } from "./late-changes";
import {
  isLate,
  LedgerWrites,
  ledgerOutcome,
  ledgerRefuse,
  ledgerWithWrites,
  potAvailableIn,
  setTransactionDeletedIn,
  type TransactionWrite,
  transactionOf,
  upsertTransactionIn,
} from "./transactions";
import type {
  ActivityUndo,
  CommandContext,
  CommandHandlers,
  CommandOf,
  Note,
} from "./types";

/** In the form, an automatic month follows edits to date, line and account.
 * Receipts and splits omit the calendar to retain the stored month. */
export function activityEditBody(
  tx: Transaction,
  calendar?: RowContext,
): TransactionUpsert {
  return {
    type: tx.type,
    amount: tx.amount,
    date: tx.date,
    countsFor:
      calendar &&
      tx.countsFor === countedMonthOf({ ...tx, countsFor: null }, calendar)
        ? null
        : tx.countsFor,
    accountId: tx.accountId,
    potId: tx.potId,
    toAccountId: tx.toAccountId,
    toPotId: tx.toPotId,
    lineId: tx.lineId,
    description: tx.description,
    name: tx.name,
    emoji: tx.emoji,
    paidFromPotId: tx.paidFromPotId,
    tags: [...tx.tags],
    clientOpId: tx.clientOpId ?? undefined,
  };
}

function changed(undo: boolean): never {
  throw ledgerRefuse.conflict(
    undo
      ? CONFLICT_MESSAGES.changedRecord
      : "Cette opération a changé. Vérifie-la avant de continuer.",
  );
}

function checkTransaction(
  state: LocalState,
  expected: Transaction,
  undo: boolean,
) {
  const stored = state.get("transaction", expected.id);
  if (!stored) changed(undo);
  const current = transactionOf(state, stored);
  // The list resolves a stale line reference to hors plan after a merge.
  if (current.lineId && !state.get("line", current.lineId))
    current.lineId = null;
  // updatedAt alone can collide between devices, or even within a millisecond.
  for (const key of Object.keys(expected) as (keyof Transaction)[]) {
    if (
      key === "tags"
        ? JSON.stringify(current.tags) !== JSON.stringify(expected.tags)
        : current[key] !== expected[key]
    )
      changed(undo);
  }
}

function checkEditType(from: Transaction["type"], to: Transaction["type"]) {
  if (
    from === "adjustment" ||
    to === "adjustment" ||
    (from === "transfer") !== (to === "transfer")
  )
    throw ledgerRefuse.invalid();
}

function repays(state: LocalState, id: Id, other?: Id): PendingTransfer[] {
  return ledgerPendingTransfers(state)
    .filter(
      (p) =>
        p.deletedAt === null &&
        p.kind === "potRepay" &&
        (p.sourceTransactionId === id ||
          (other !== undefined && p.sourceTransactionId === other)),
    )
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function checkRepays(rows: PendingTransfer[], expected: PendingTransfer[]) {
  if (
    rows.length !== expected.length ||
    expected.some((p, i) =>
      (Object.keys(p) as (keyof PendingTransfer)[]).some(
        (k) => rows[i]?.[k] !== p[k],
      ),
    )
  )
    changed(true);
}

function applyActivity(
  state: LocalState,
  { transaction: tx, action }: CommandOf<"transaction.activity">,
  ctx: CommandContext,
) {
  checkTransaction(state, tx, action.kind === "undo");
  const writes = new LedgerWrites();
  const notes: Note[] = [];
  let after = state;
  function collect(write: TransactionWrite): Transaction {
    writes.put(...write.writes.list());
    notes.push(...write.notes);
    after = ledgerWithWrites(state, writes.list(), ctx);
    return write.response.transaction;
  }
  function save(id: Id, body: TransactionUpsert, repaymentLimit?: Cents) {
    // Split, repeat and undo synthesize a request. Apply all ordinary write
    // validations even for older imported rows.
    const parsed = transactionUpsertSchema.safeParse(body);
    if (!parsed.success)
      throw ledgerRefuse.invalid(parsed.error.issues[0]?.message);
    const saved = collect(
      upsertTransactionIn(
        after,
        id,
        parsed.data,
        ctx,
        ctx.today,
        repaymentLimit,
      ),
    );
    if (saved.type === "transfer") {
      // Increasing a withdrawal or undoing a deposit can consume money
      // already owed back. Check the actual projected balances, including
      // start dates, and allow a correction that improves a prior deficit.
      for (const potId of new Set([saved.potId, tx.toPotId])) {
        const pot = potId && state.get("pot", potId);
        if (!pot) continue;
        // Do not let a transfer silently shrink a prior reservation.
        const remaining = potAvailableIn(after, pot, [], state);
        if (remaining >= 0) continue;
        const before = potAvailableIn(state, pot);
        if (remaining < before) {
          if (action.kind === "undo") changed(true);
          throw ledgerRefuse.invalid(
            potOverdrawnError(
              pot.name,
              potId === saved.potId ? saved.amount + remaining : before,
            ),
          );
        }
      }
    }
    return saved;
  }

  if (action.kind === "undo") {
    const { original, remainder } = action;
    if (
      (!original || remainder) &&
      (tx.type !== "expense" || tx.source !== "manual")
    )
      throw ledgerRefuse.invalid();
    if (remainder) {
      if (
        !original ||
        original.id !== remainder.id ||
        remainder.id === tx.id ||
        original.amount !== remainder.amount + tx.amount
      )
        throw ledgerRefuse.invalid();
      checkTransaction(state, remainder, true);
    } else if (original && original.id !== tx.id) throw ledgerRefuse.invalid();
    checkRepays(repays(state, tx.id, remainder?.id), action.repays);
    let restored = tx;
    // Remove the new piece first so its pot money is available again.
    if (!original || remainder)
      restored = collect(setTransactionDeletedIn(after, tx.id, true, ctx));
    if (original) {
      checkEditType((remainder ?? tx).type, original.type);
      restored = save(
        original.id,
        {
          ...activityEditBody(original),
          pendingTransferId: action.originalRepayId ?? undefined,
        },
        action.covered,
      );
      if (
        restored.lineId !== original.lineId ||
        restored.paidFromPotId !== original.paidFromPotId ||
        potCovered(restored, repays(after, original.id)) !== action.covered
      )
        changed(true);
    }
    // A receipt only reverses its own operation, never a later correction.
    return {
      writes: writes.list(),
      notes,
      result: { transaction: restored, undo: action },
    };
  }

  const originalRepays = repays(state, tx.id);
  const covered = potCovered(tx, originalRepays);
  let result: Transaction;
  let remainder: Transaction | null = null;
  if (action.kind === "edit") {
    checkEditType(tx.type, action.body.type);
    // Setup's opening rows allow only the amount and line. A later entry
    // dated before the start is different: fixing its date makes it count.
    if (
      tx.beforePocket &&
      isLate(tx.date, tx, ledgerCalendar(state)) !== true
    ) {
      const { amount, lineId } = action.body;
      const allowed = { ...activityEditBody(tx), amount, lineId };
      for (const field of Object.keys(allowed) as (keyof TransactionUpsert)[]) {
        if (
          field !== "clientOpId" &&
          JSON.stringify(action.body[field]) !== JSON.stringify(allowed[field])
        )
          throw ledgerRefuse.invalid();
      }
    }
    if (action.body.lineId && action.body.lineId !== tx.lineId) {
      const line = state.get("line", action.body.lineId);
      if (!line || line.archivedAt) changed(false);
    }
    if (
      action.body.accountId !== tx.accountId &&
      state.get("account", action.body.accountId)?.archivedAt
    )
      changed(false);
    if (
      action.body.toAccountId &&
      action.body.toAccountId !== tx.toAccountId &&
      state.get("account", action.body.toAccountId)?.archivedAt
    )
      changed(false);
    // A name, line or date edit must not draw extra money from a pot
    // just because its balance rose since the original purchase.
    const preservePartial =
      tx.paidFromPotId !== null &&
      tx.paidFromPotId === action.body.paidFromPotId &&
      covered > 0 &&
      covered < tx.amount;
    result = save(
      tx.id,
      { ...action.body, clientOpId: tx.clientOpId ?? undefined },
      preservePartial ? covered : undefined,
    );
  } else {
    const line = tx.lineId ? state.get("line", tx.lineId) : null;
    if (
      tx.type !== "expense" ||
      tx.beforePocket ||
      (tx.lineId && line?.kind !== "spending")
    )
      throw ledgerRefuse.invalid();
    const body = activityEditBody(tx);
    if (action.kind === "repeat") {
      const account = state.get("account", tx.accountId);
      if (!account || account.archivedAt || line?.archivedAt)
        throw ledgerRefuse.invalid();
      result = save(ctx.newId(), {
        ...body,
        date: ctx.today,
        countsFor: null,
        tags: [],
        clientOpId: undefined,
      });
      if (tx.paidFromPotId && !result.paidFromPotId) {
        const pot = state.get("pot", tx.paidFromPotId);
        if (!pot) throw ledgerRefuse.notFound();
        throw ledgerRefuse.invalid(potOverdrawnError(pot.name, 0));
      }
    } else {
      const { amount, lineId } = action;
      const target = lineId ? state.get("line", lineId) : null;
      if (
        amount >= tx.amount ||
        !isCounted(tx, ledgerCalendar(state)) ||
        tx.lineId === lineId ||
        (lineId && (target?.kind !== "spending" || target.archivedAt)) ||
        originalRepays.some((p) => p.doneAt !== null)
      )
        throw ledgerRefuse.invalid();
      // Devices splitting the same revision offline must write the same
      // pair of ids. The store stamps all writes of one command together.
      const revision = state.record("transaction", tx.id)?.hlc;
      if (!revision) changed(false);
      const partId = idFor("transaction", ["split", tx.id, revision]);
      if (state.record("transaction", partId)) changed(false);
      // Fill the original piece first and carry only the excess coverage
      // onto the new piece. A split never spends more of the pot.
      remainder = save(tx.id, { ...body, amount: tx.amount - amount }, covered);
      const name =
        tx.name ??
        (!tx.description && line && line.name.length <= EXPENSE_NAME_MAX
          ? line.name
          : null);
      result = save(
        partId,
        {
          ...body,
          amount,
          lineId,
          name,
          countsFor: remainder.countsFor,
          clientOpId: undefined,
          pendingTransferId: idFor("pendingTransfer", ["split", partId]),
        },
        Math.max(0, covered - remainder.amount),
      );
      const payments = repays(after, tx.id, partId);
      if (
        potCovered(result, payments) + potCovered(remainder, payments) !==
        covered
      )
        changed(false);
    }
  }
  const undo: ActivityUndo = {
    kind: "undo",
    original: action.kind === "repeat" ? null : tx,
    remainder,
    repays: repays(after, result.id, remainder?.id),
    originalRepayId: originalRepays[0]?.id ?? null,
    covered,
  };
  return {
    writes: writes.list(),
    notes,
    result: { transaction: result, undo },
  };
}

export const activityCommands: CommandHandlers<"transaction.activity"> = {
  "transaction.activity": (state, command, ctx) =>
    ledgerOutcome(() => applyActivity(state, command, ctx)),
};
