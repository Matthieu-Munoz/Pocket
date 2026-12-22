// Due items: _Valider_ and _Pas ce mois-ci_ (the service `due.ts`, as
// commands; Task L1).
//
// - _Valider_ logs the occurrence: `source: "due"`, counting for the item's
//   month (always, even paid in the next one), occurrence month the same; an
//   income line logs income, a bill an expense, a savings line a transfer to
//   its pot's account and pot. A bill with `paidFromPotId` is paid from that
//   pot (`planBillFromPot`); an empty or archived pot covers nothing.
//   Idempotent by the client's `transactionId`: a second validate answers the
//   stored row and writes nothing. Early is fine, but never after today
//   (400 `futureDate`). Into a closed month it is taken (an op made offline
//   before the close): its late change is derived, its log written. Dated
//   before the first month's start, it is a late row like any other (`isLate`).
// - _Pas ce mois-ci_ sets the line's override for the month to 0 (created or
//   replaced) and answers the amount it had before (null: none), for undo. A
//   new override is `idFor("lineOverride", [lineId, month])`; an existing one
//   for the line and month (a legacy id) keeps its id. It refuses a closed
//   month (409, _Novembre est clôturé : ses montants ne changeront pas._).
// - Both refuse a spending line (400) and, before setup's start day, 409
//   `setupNotStarted`.
import {
  CONFLICT_MESSAGES,
  monthClosedMessage,
  VALIDATION_MESSAGES,
} from "../api/errors";
import type { DueValidateRequest } from "../api/months";
import type { Line } from "../domain/lines";
import { SCHEMA_MESSAGES } from "../domain/messages";
import type { Id, MonthKey } from "../domain/primitives";
import type { TransactionType } from "../domain/transactions";
import type { MonthStartRule } from "../engine/calendar";
import { dueItems } from "../engine/month";
import { loanEndedBefore } from "../engine/schedule";
import { idFor } from "../local/ids";
import type { DataOf } from "../local/records";
import type { LocalState } from "../local/types";
import { monthInputWithRules } from "../views/month-input";
import { closedMonthEditWrites } from "./closed-edits";
import { validateCorrection } from "./due-correction";
import { isMonthClosedIn, ledgerCalendar } from "./late-changes";
import {
  isLate,
  LedgerWrites,
  ledgerOutcome,
  ledgerRequireRules,
  ledgerWithWrites,
  planBillFromPot,
  ledgerRefuse as refuse,
  rowWrite,
  storedTransaction,
  transactionOf,
  upsertTransactionIn,
} from "./transactions";
import type { CommandContext, CommandHandlers, Note } from "./types";

/** The dated line a due item is on. */
function dueLine(state: LocalState, lineId: Id, month: MonthKey): Line {
  const line = state.get("line", lineId);
  if (!line) throw refuse.notFound();
  // Spending lines have no due date: nothing to validate or skip.
  if (line.kind === "spending") throw refuse.invalid();
  if (
    line.archivedAt !== null &&
    loanEndedBefore(line, month, state.all("monthClose"))
  ) {
    throw refuse.conflict(CONFLICT_MESSAGES.changedDue);
  }
  return line;
}

const TYPE_OF = {
  income: "income",
  bill: "expense",
  savings: "transfer",
} as const satisfies Record<Exclude<Line["kind"], "spending">, TransactionType>;

/** Where a savings line's money goes: its pot and the pot's account. */
function destination(
  state: LocalState,
  line: Line,
  accountId: Id,
): { toAccountId: Id | null; toPotId: Id | null } {
  if (line.kind !== "savings") return { toAccountId: null, toPotId: null };
  if (line.potId === null) {
    throw refuse.invalid(SCHEMA_MESSAGES.savingsWithoutPot);
  }
  const pot = state.get("pot", line.potId);
  if (!pot) throw refuse.notFound();
  if (
    pot.archivedAt !== null ||
    state.get("account", pot.accountId)?.archivedAt !== null
  )
    throw refuse.invalid(SCHEMA_MESSAGES.archivedDestination);
  if (pot.accountId === accountId) {
    throw refuse.invalid(SCHEMA_MESSAGES.transferSameAccount);
  }
  return { toAccountId: pot.accountId, toPotId: line.potId };
}

/**
 * A confirmation from a pending item is conditional. Re-read it at the
 * serialized write, even if a stale screen or another tab initiated it.
 * A separate recorded payment or a replay with the same id is not a new
 * confirmation. Never merge existing transactions by amount or date.
 */
function requirePending(
  state: LocalState,
  rules: MonthStartRule[],
  body: Pick<DueValidateRequest, "lineId" | "month">,
  ctx: CommandContext,
) {
  const input = monthInputWithRules(state, rules, body.month);
  const item = dueItems(input, ctx.today).find((d) => d.lineId === body.lineId);
  if (item?.status === "settled") {
    throw refuse.conflict(CONFLICT_MESSAGES.automaticEntryExists);
  }
  if (!item || item.status === "skipped") {
    throw refuse.conflict(CONFLICT_MESSAGES.changedDue);
  }
}

/** The write rule of `due.validate`, for the command and Plan's own callers. */
export function validateDueIn(
  state: LocalState,
  body: DueValidateRequest,
  ctx: CommandContext,
  pendingOnly = false,
) {
  const rules = ledgerRequireRules(state);
  const id = body.transactionId ?? ctx.newId();
  const stored = storedTransaction(state, id);
  if (stored) {
    const transaction = transactionOf(state, stored);
    if (pendingOnly) {
      // A retry can only correct the original, still-live payment. A plain
      // upsert after returning to the form could undo a concurrent deletion.
      if (
        stored.deletedAt !== null ||
        stored.source !== "due" ||
        stored.lineId !== body.lineId ||
        stored.occurrenceMonth !== body.month ||
        stored.countsFor !== body.month
      ) {
        throw refuse.conflict(CONFLICT_MESSAGES.changedDue);
      }
      if (stored.accountId !== body.accountId) {
        throw refuse.conflict(CONFLICT_MESSAGES.automaticEntryExists);
      }
      const correction = validateCorrection(transaction, body);
      if (correction) {
        const updated = upsertTransactionIn(state, id, correction, ctx);
        return {
          writes: updated.writes.list(),
          result: { transaction: updated.response.transaction },
          notes: updated.notes,
        };
      }
    }
    return { writes: [], result: { transaction }, notes: [] as Note[] };
  }
  const line = dueLine(state, body.lineId, body.month);
  if (body.date > ctx.today) {
    throw refuse.invalid(VALIDATION_MESSAGES.futureDate);
  }
  const to = destination(state, line, body.accountId);
  const account = state.get("account", body.accountId);
  if (!account) throw refuse.notFound();
  if (account.archivedAt !== null)
    throw refuse.invalid(SCHEMA_MESSAGES.archivedPayer);
  if (pendingOnly) requirePending(state, rules, body, ctx);
  const late = isLate(body.date, null, ledgerCalendar(state, rules)) === true;
  const payment = planBillFromPot(
    state,
    id,
    {
      amount: body.amount,
      accountId: body.accountId,
      paidFromPotId: line.kind === "bill" ? line.paidFromPotId : null,
      month: body.month,
      repayId: body.pendingTransferId,
      late,
    },
    ctx,
  );
  const row: DataOf<"transaction"> = {
    id,
    createdAt: ctx.now,
    updatedAt: ctx.now,
    type: TYPE_OF[line.kind as keyof typeof TYPE_OF],
    amount: body.amount,
    date: body.date,
    countsFor: body.month,
    accountId: body.accountId,
    potId: null,
    ...to,
    lineId: line.id,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: payment.paidFromPotId,
    tags: [],
    beforePocket: late,
    source: "due",
    occurrenceMonth: body.month,
    deletedAt: null,
    clientOpId: null,
  };
  const writes = new LedgerWrites();
  writes.put(
    rowWrite("transaction", row),
    ...payment.writes,
    ...closedMonthEditWrites(state, null, row, ctx),
  );
  const notes: Note[] = isMonthClosedIn(state, body.month)
    ? [{ code: "closedMonth", month: body.month }]
    : [];
  const after = ledgerWithWrites(state, writes.list(), ctx);
  return {
    writes: writes.list(),
    result: { transaction: transactionOf(after, row) },
    notes,
  };
}

/** The month's override for a line, live, whatever its id. */
function overrideOf(state: LocalState, lineId: Id, month: MonthKey) {
  return (
    state
      .all("lineOverride")
      .find((o) => o.lineId === lineId && o.month === month) ?? null
  );
}

export const dueCommands: CommandHandlers<"due.validate" | "due.skip"> = {
  "due.validate": (state, command, ctx) =>
    ledgerOutcome(() =>
      validateDueIn(state, command.body, ctx, command.pendingOnly),
    ),

  "due.skip": (state, { body, pendingOnly }, ctx) =>
    ledgerOutcome(() => {
      const rules = ledgerRequireRules(state);
      dueLine(state, body.lineId, body.month);
      if (isMonthClosedIn(state, body.month)) {
        throw refuse.conflict(monthClosedMessage(body.month));
      }
      if (pendingOnly) requirePending(state, rules, body, ctx);
      const before = overrideOf(state, body.lineId, body.month);
      const id = before?.id ?? idFor("lineOverride", [body.lineId, body.month]);
      const override: DataOf<"lineOverride"> = before
        ? { ...before, amount: 0, updatedAt: ctx.now }
        : {
            id,
            createdAt: ctx.now,
            updatedAt: ctx.now,
            lineId: body.lineId,
            month: body.month,
            amount: 0,
          };
      return {
        writes: [{ kind: "lineOverride", id, data: override }],
        result: { override, previous: before?.amount ?? null },
        notes: [],
      };
    }),
};
