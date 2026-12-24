// Transactions: upsert, delete, restore (the service `transactions.ts`, as a
// command; Task L1). The rules are the service's, moved:
//
// - An upsert is idempotent by the client's id: the same body twice writes
//   nothing the second time and answers the same row. An upsert on a
//   soft-deleted row restores it with the edit.
// - `countsFor` is stored resolved: the month given, else the one its date is
//   in on the row's own calendar (`countedMonthOf`: its line's account, or
//   the account that paid).
// - A line that isn't a live record: saved hors plan with note `lineGone`.
//   A write touching a closed month (before or after) answers `closedMonth`;
//   its late change is derived (`late-changes.ts`), and the closed-month log
//   gets its records (`closed-edits.ts`).
// - Tags fold into `transaction.tags` (tag record ids). A name equal to a
//   known tag's but for case is that tag, spelled as first stored; a new one
//   is `idFor("tag", [name])`, so two devices creating it make one record.
// - Paying from a pot: this file is the only code that creates or moves a
//   `potRepay`. An expense with `paidFromPotId` gets one for what the pot can
//   cover (`spendFromPot` over its available amount, its own repay left out);
//   an empty pot covers nothing and the expense is stored without the pot.
//   Once that repay is done the expense's pot can't change (409). Deleting
//   the expense deletes its undone repay with the same `deletedAt`;
//   restoring brings those back, re-checked against the pot.
// - Deleting a transfer that _C’est fait_ wrote reopens its pending transfer;
//   restoring it closes it again.
// - A soft delete writes the row with its `deletedAt` as a tombstone that
//   keeps its data (`RecordWrite.deletedAt`): restore, undo and the automatic
//   entries' "deleted stays deleted" read it.
// - No locks: the store runs one command at a time on a device. Two offline
//   devices can still overdraw a pot together; the figures read what the pot
//   covers (design §5.3).
import {
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  VALIDATION_MESSAGES,
} from "../api/errors";
import type { TransactionNote, TransactionResponse } from "../api/transactions";
import { SCHEMA_MESSAGES } from "../domain/messages";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction, TransactionUpsert } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { countedMonthOf, type RowContext } from "../engine/account-months";
import { potBalance } from "../engine/balances";
import type { MonthStartRule } from "../engine/calendar";
import {
  type CountedRow,
  firstMonthOf,
  isCounted,
} from "../engine/first-month";
import { potAvailable, spendFromPot } from "../engine/pots";
import { idFor } from "../local/ids";
import { type DataOf, potOrderOf, RECORD_VERSION } from "../local/records";
import type { LocalRecord, LocalState, RecordKind } from "../local/types";
import { closedMonthEditsOf, closedMonthEditWrites } from "./closed-edits";
import {
  isMonthClosedIn,
  ledgerCalendar,
  ledgerPendingTransfers,
  ledgerRules,
  ledgerTransactions,
  sortTagNames,
  storedPendingTransfers,
  tagNamesById,
  transactionRowOf,
} from "./late-changes";
import type {
  CommandContext,
  CommandErrorCode,
  CommandHandlers,
  CommandOutcome,
  Note,
  RecordWrite,
} from "./types";

type TxRow = DataOf<"transaction">;
type PotRow = DataOf<"pot">;

// ---- refusals and write sets (shared by the ledger's command files) ----

/** A command's refusal, thrown inside a rule and answered by `ledgerOutcome`. */
export class LedgerRefusal extends Error {
  readonly code: CommandErrorCode;
  constructor(code: CommandErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "LedgerRefusal";
  }
}

/** The services' refusals, with their French messages. */
export const ledgerRefuse = {
  notFound: () => new LedgerRefusal("not_found", ERROR_MESSAGES.not_found),
  invalid: (message: string = ERROR_MESSAGES.invalid) =>
    new LedgerRefusal("invalid", message),
  conflict: (message: string) => new LedgerRefusal("conflict", message),
};
const refuse = ledgerRefuse;

/** Runs a rule: its refusal becomes `{ error, message }`, nothing written. */
export function ledgerOutcome<R>(
  rule: () => { writes: RecordWrite[]; result: R; notes: Note[] },
): CommandOutcome<R> {
  try {
    return rule();
  } catch (error) {
    if (error instanceof LedgerRefusal) {
      return { error: error.code, message: error.message };
    }
    throw error;
  }
}

/** The rules before setup's start day: 409 `setupNotStarted`. */
export function ledgerRequireRules(state: LocalState): MonthStartRule[] {
  const rules = ledgerRules(state);
  if (rules.length === 0) {
    throw refuse.conflict(CONFLICT_MESSAGES.setupNotStarted);
  }
  return rules;
}

/** A command's writes, one per record: a later write of a record replaces the earlier one. */
export class LedgerWrites {
  private readonly byKey = new Map<string, RecordWrite>();

  put(...writes: RecordWrite[]): void {
    for (const w of writes) {
      const key = `${w.kind}:${w.id}`;
      this.byKey.delete(key);
      this.byKey.set(key, w);
    }
  }

  list(): RecordWrite[] {
    return [...this.byKey.values()];
  }
}

/** A transaction or pending transfer row as a write: a soft-deleted row is a tombstone that keeps it. */
export function rowWrite<K extends "transaction" | "pendingTransfer">(
  kind: K,
  row: DataOf<K>,
): RecordWrite {
  return (
    row.deletedAt === null
      ? { kind, id: row.id, data: row }
      : { kind, id: row.id, data: row, deletedAt: row.deletedAt }
  ) as RecordWrite;
}

const recordKey = (kind: RecordKind, id: Id) => `${kind}:${id}`;

/** A tombstone's row as the store keeps it: its own `deletedAt` is the record's. */
function tombstoneData<D>(data: D, deletedAt: string): D {
  if (data !== null && typeof data === "object" && "deletedAt" in data) {
    return { ...data, deletedAt };
  }
  return data;
}

/**
 * The state with `writes` applied as the store would (a null `data` is a
 * tombstone keeping the last data): how a command reads what it has already
 * decided, or a test the state after a command.
 */
export function ledgerWithWrites(
  state: LocalState,
  writes: readonly RecordWrite[],
  ctx: Pick<CommandContext, "now" | "deviceId">,
): LocalState {
  if (writes.length === 0) return state;
  const over = new Map<string, LocalRecord>();
  for (const w of writes) {
    const key = recordKey(w.kind, w.id);
    const prev = over.get(key) ?? state.record(w.kind, w.id);
    const base = {
      kind: w.kind,
      id: w.id,
      v: RECORD_VERSION[w.kind],
      potOrder: potOrderOf(prev),
      hlc: prev?.hlc ?? `0000000000000-0000-${ctx.deviceId}`,
      ...(prev?.origin ? { origin: prev.origin } : {}),
    };
    over.set(
      key,
      (w.data === null
        ? {
            ...base,
            deletedAt: prev?.deletedAt ?? ctx.now,
            // A purge keeps no data.
            data: w.purge
              ? null
              : tombstoneData(prev?.data ?? null, prev?.deletedAt ?? ctx.now),
          }
        : {
            ...base,
            deletedAt: w.deletedAt ?? null,
            data: w.data,
          }) as LocalRecord,
    );
  }
  const live = (r: LocalRecord) => r.deletedAt === null && r.data !== null;
  const recordsOf = <K extends RecordKind>(kind: K): LocalRecord<K>[] => {
    const merged = new Map<Id, LocalRecord<K>>();
    for (const r of state.records(kind)) merged.set(r.id, r);
    for (const r of over.values()) {
      if (r.kind === kind) merged.set(r.id, r as LocalRecord<K>);
    }
    return [...merged.values()].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    );
  };
  return {
    get(kind, id) {
      const r = over.get(recordKey(kind, id)) ?? state.record(kind, id);
      return r && live(r) ? (r.data as never) : null;
    },
    all(kind) {
      return recordsOf(kind)
        .filter(live)
        .map((r) => r.data as never);
    },
    record(kind, id) {
      return (over.get(recordKey(kind, id)) ?? state.record(kind, id)) as never;
    },
    records(kind) {
      return recordsOf(kind);
    },
  };
}

// ---- reading ----

/** A row as the routes answer it: tag ids read as names, in name order. */
export function transactionOf(state: LocalState, row: TxRow): Transaction {
  const names = tagNamesById(state);
  return {
    ...row,
    tags: sortTagNames(
      row.tags.flatMap((id) => {
        const name = names.get(id);
        return name === undefined ? [] : [name];
      }),
    ),
  };
}

/** The transaction, soft-deleted or not; null when unknown or wiped. */
export function storedTransaction(state: LocalState, id: Id): TxRow | null {
  return transactionRowOf(state.record("transaction", id));
}

/**
 * _Ajoutée après clôture_'s other half (Phase 6): the live transactions the
 * closed-month log says left `month` (`movedOut`), wherever they count now,
 * newest first.
 */
export function transactionsMovedOutOf(
  state: LocalState,
  month: MonthKey,
): Transaction[] {
  const ids = new Set(
    closedMonthEditsOf(state, [month])
      .filter((e) => e.kind === "movedOut")
      .map((e) => e.transactionId),
  );
  return state
    .all("transaction")
    .filter((t) => ids.has(t.id))
    .sort((a, b) =>
      a.date !== b.date
        ? a.date < b.date
          ? 1
          : -1
        : a.createdAt !== b.createdAt
          ? a.createdAt < b.createdAt
            ? 1
            : -1
          : a.id < b.id
            ? 1
            : -1,
    )
    .map((t) => transactionOf(state, t));
}

/**
 * `lineGone` after a merge (design §5.3): every live transaction left on a
 * line whose tombstone just came in. `state` is the merged state, `incoming`
 * the records the merge took.
 */
export function lineGoneNotes(
  state: LocalState,
  incoming: readonly LocalRecord[],
): Note[] {
  const gone = new Set(
    incoming
      .filter(
        (r) =>
          r.kind === "line" &&
          r.deletedAt !== null &&
          state.get("line", r.id) === null,
      )
      .map((r) => r.id),
  );
  if (gone.size === 0) return [];
  return state
    .all("transaction")
    .filter((t) => t.lineId !== null && gone.has(t.lineId))
    .map((t) => ({ code: "lineGone", transactionId: t.id }));
}

// ---- pots: what they can cover, and the potRepay of a pot-paid expense ----

/**
 * What the pot can still cover (`potAvailable`: balance − owed back), leaving
 * out the pending transfers `excluding` names (the write's own repay).
 */
export function potAvailableIn(
  state: LocalState,
  pot: PotRow,
  excluding: readonly Id[] = [],
  reservations: LocalState = state,
): Cents {
  const account = state.record("account", pot.accountId)?.data;
  const balance = potBalance(
    pot,
    ledgerTransactions(state),
    ledgerPendingTransfers(reservations).filter(
      (p) => !excluding.includes(p.id),
    ),
    account?.startingDate ?? ("0000-01-01" as IsoDate),
  );
  return potAvailable({ ...pot, ...balance });
}

/** The expense's potRepay rows, deleted ones included, oldest first. */
function repaysOf(state: LocalState, id: Id): PendingTransfer[] {
  return ledgerPendingTransfers(state).filter(
    (p) => p.sourceTransactionId === id && p.kind === "potRepay",
  );
}

function softDeleted(row: PendingTransfer, at: string): PendingTransfer {
  return { ...row, deletedAt: at, updatedAt: at };
}

/** The expense's pot payment: the `paidFromPotId` to store and the repay writes. */
type PotPayment = { paidFromPotId: Id | null; writes: RecordWrite[] };

function planPotPayment(
  state: LocalState,
  id: Id,
  body: Pick<
    TransactionUpsert,
    "type" | "amount" | "accountId" | "paidFromPotId" | "pendingTransferId"
  >,
  stored: TxRow | null,
  sourceMonth: MonthKey,
  ctx: CommandContext,
  late = false,
): PotPayment {
  const wanted = body.paidFromPotId;
  // Only an expense is paid from a pot.
  if (wanted !== null && body.type !== "expense") throw refuse.invalid();
  const repays = stored ? repaysOf(state, id) : [];
  const current = repays.find((r) => r.deletedAt === null);

  // Done: the money has moved; the pot stays.
  if (current && current.doneAt !== null) {
    if (wanted !== current.fromPotId) {
      throw refuse.conflict(ERROR_MESSAGES.invalid);
    }
    return { paidFromPotId: wanted, writes: [] };
  }
  const dropCurrent = current
    ? [rowWrite("pendingTransfer", softDeleted(current, ctx.now))]
    : [];
  if (wanted === null) return { paidFromPotId: null, writes: dropCurrent };

  const pot = state.get("pot", wanted);
  if (!pot) {
    if (stored?.paidFromPotId !== wanted || stored.deletedAt !== null) {
      throw refuse.notFound();
    }
    // Deleted since: the expense stays editable. It has no repayment to
    // make, a deleted pot funds none (`ledgerPendingTransfers`).
    return { paidFromPotId: wanted, writes: [] };
  }
  // An archived pot can't be chosen; an expense already on it stays editable.
  if (
    stored?.paidFromPotId !== wanted &&
    (pot.archivedAt !== null ||
      state.get("account", pot.accountId)?.archivedAt !== null)
  ) {
    throw refuse.invalid();
  }
  // Paid before the month started: the balances hold it, nothing to repay.
  if (late) return { paidFromPotId: pot.id, writes: dropCurrent };
  const own = current && current.fromPotId === wanted ? [current.id] : [];
  const covered = spendFromPot(
    potAvailableIn(state, pot, own),
    body.amount,
  ).fromPot;
  // An empty pot covers nothing: no repay, and the expense isn't pot-paid.
  if (covered <= 0) return { paidFromPotId: null, writes: dropCurrent };

  const fields = {
    fromAccountId: pot.accountId,
    fromPotId: pot.id,
    toAccountId: body.accountId,
    toPotId: null,
    amount: covered,
    sourceMonth,
  };
  // The live repay moves; else the one the client named, or the one deleted
  // with the expense (a replay of its upsert), comes back.
  const target =
    current ??
    repays.find((r) => r.id === body.pendingTransferId && r.doneAt === null) ??
    (stored?.deletedAt
      ? repays.find((r) => r.deletedAt === stored.deletedAt && !r.doneAt)
      : undefined);
  if (target) {
    const same =
      target.deletedAt === null &&
      (Object.keys(fields) as (keyof typeof fields)[]).every(
        (k) => fields[k] === target[k],
      );
    return {
      paidFromPotId: pot.id,
      writes: same
        ? []
        : [
            rowWrite("pendingTransfer", {
              ...target,
              ...fields,
              deletedAt: null,
              updatedAt: ctx.now,
            }),
          ],
    };
  }
  // The client's id, unless it names another row: then a new one.
  const repayId =
    body.pendingTransferId !== undefined &&
    state.record("pendingTransfer", body.pendingTransferId) === null
      ? body.pendingTransferId
      : ctx.newId();
  return {
    paidFromPotId: pot.id,
    writes: [
      rowWrite("pendingTransfer", {
        id: repayId,
        createdAt: ctx.now,
        updatedAt: ctx.now,
        kind: "potRepay",
        ...fields,
        sourceTransactionId: id,
        doneAt: null,
        transferTransactionId: null,
        deletedAt: null,
      }),
    ],
  };
}

/**
 * A new bill row another command writes itself (an automatic entry, a
 * validated due item), paid from its line's pot: its potRepay decided as an
 * upsert's is. A pot gone or archived covers nothing, like an empty one: the
 * bill is stored without it. `repayId` names the repay (the client's, or a
 * deterministic one for an automatic entry).
 */
export function planBillFromPot(
  state: LocalState,
  id: Id,
  bill: {
    amount: Cents;
    accountId: Id;
    paidFromPotId: Id | null;
    month: MonthKey;
    repayId?: Id;
    /** Dated before the first month's start (`isLate`): nothing to repay. */
    late?: boolean;
  },
  ctx: CommandContext,
): PotPayment {
  const potId = bill.paidFromPotId;
  if (potId === null) return { paidFromPotId: null, writes: [] };
  const pot = state.get("pot", potId);
  if (
    !pot ||
    pot.archivedAt !== null ||
    state.get("account", pot.accountId)?.archivedAt !== null
  ) {
    return { paidFromPotId: null, writes: [] };
  }
  return planPotPayment(
    state,
    id,
    {
      type: "expense",
      amount: bill.amount,
      accountId: bill.accountId,
      paidFromPotId: potId,
      pendingTransferId: bill.repayId,
    },
    null,
    bill.month,
    ctx,
    bill.late,
  );
}

/** The pending transfers _C’est fait_ closed with transfer `id`: reopened when it is deleted. */
function reopenDoneBy(state: LocalState, id: Id, ctx: CommandContext) {
  return ledgerPendingTransfers(state)
    .filter(
      (p) =>
        p.transferTransactionId === id &&
        p.doneAt !== null &&
        p.deletedAt === null,
    )
    .map((p) =>
      rowWrite("pendingTransfer", { ...p, doneAt: null, updatedAt: ctx.now }),
    );
}

/** ...and closed again when it comes back. */
function closeAgainBy(state: LocalState, id: Id, ctx: CommandContext) {
  // A concurrent close may have hidden the undone instruction. Restoring
  // its linked transaction still means the money actually moved.
  return storedPendingTransfers(state)
    .filter(
      (p) =>
        p.transferTransactionId === id &&
        p.doneAt === null &&
        p.deletedAt === null,
    )
    .map((p) =>
      rowWrite("pendingTransfer", {
        ...p,
        doneAt: ctx.now,
        updatedAt: ctx.now,
      }),
    );
}

/**
 * A restored expense's repays deleted with it come back, each re-checked
 * against what its pot has now (never more than the expense); one the pot
 * can no longer cover stays deleted. Answers the `paidFromPotId` to store.
 */
function restoreRepays(
  state: LocalState,
  row: TxRow,
  deletedAt: string,
  writes: LedgerWrites,
  ctx: CommandContext,
): Id | null {
  const deletedWith = repaysOf(state, row.id).filter(
    (r) => r.deletedAt === deletedAt && r.doneAt === null,
  );
  if (deletedWith.length === 0) return row.paidFromPotId;
  let paidFrom: Id | null = null;
  for (const repay of deletedWith) {
    const pot =
      repay.fromPotId === null ? null : state.get("pot", repay.fromPotId);
    if (!pot || paidFrom !== null) continue;
    const amount = spendFromPot(
      potAvailableIn(state, pot),
      Math.min(repay.amount, row.amount) as Cents,
    ).fromPot;
    if (amount <= 0) continue;
    writes.put(
      rowWrite("pendingTransfer", {
        ...repay,
        deletedAt: null,
        amount,
        updatedAt: ctx.now,
      }),
    );
    paidFrom = pot.id;
  }
  return paidFrom;
}

// ---- writing ----

/** A tag's key: equal names but for case (and composition) are one tag. */
const tagKey = (name: string) => name.normalize("NFC").toLowerCase();

/**
 * The tag ids for `names`, with the writes creating the missing ones (first
 * spelling given), in the order given, duplicates folded.
 */
function resolveTags(
  state: LocalState,
  names: readonly string[],
  ctx: CommandContext,
): { ids: Id[]; writes: RecordWrite[] } {
  const known = new Map<string, Id>();
  for (const tag of state.all("tag")) {
    const key = tagKey(tag.name);
    if (!known.has(key)) known.set(key, tag.id);
  }
  const ids: Id[] = [];
  const writes: RecordWrite[] = [];
  for (const name of names) {
    const key = tagKey(name);
    let id = known.get(key);
    if (id === undefined) {
      id = idFor("tag", [name]);
      known.set(key, id);
      writes.push({
        kind: "tag",
        id,
        data: { id, name, createdAt: ctx.now, updatedAt: ctx.now },
      });
    }
    if (!ids.includes(id)) ids.push(id);
  }
  return { ids, writes };
}

const sameTags = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && b.every((id) => a.includes(id));

/**
 * Each pot sits in its account: `potId` in `accountId`, `toPotId` in
 * `toAccountId` (400 when not); an unknown pot is a 404. A live transfer keeps
 * a pot deleted since, as an archived one, while that side doesn't change.
 */
function checkPots(
  state: LocalState,
  body: Pick<
    TransactionUpsert,
    "accountId" | "potId" | "toAccountId" | "toPotId"
  >,
  stored: TxRow | null,
): void {
  for (const [potId, accountId, prior, priorAccount] of [
    [body.potId, body.accountId, stored?.potId, stored?.accountId],
    [body.toPotId, body.toAccountId, stored?.toPotId, stored?.toAccountId],
  ] as const) {
    if (potId === null) continue;
    const pot = state.get("pot", potId);
    if (!pot) {
      if (
        prior === potId &&
        priorAccount === accountId &&
        stored?.deletedAt === null
      ) {
        continue;
      }
      throw refuse.notFound();
    }
    if (pot.accountId !== accountId) throw refuse.invalid();
    if (
      pot.archivedAt !== null &&
      (prior !== potId || stored?.deletedAt !== null)
    ) {
      throw refuse.invalid(SCHEMA_MESSAGES.archivedTransfer);
    }
  }
}

/**
 * One live automatic entry per line and occurrence (the legacy partial unique
 * index). Two that count for different months are two payments: the first was
 * placed again when its account changed its month (`placeAgain`).
 */
function checkAutomaticOccurrence(state: LocalState, row: TxRow): void {
  if (
    row.deletedAt !== null ||
    row.source !== "automatic" ||
    row.lineId === null ||
    row.occurrenceMonth === null
  ) {
    return;
  }
  const calendar = ledgerCalendar(state);
  const other = state
    .all("transaction")
    .some(
      (t) =>
        t.id !== row.id &&
        t.source === "automatic" &&
        t.lineId === row.lineId &&
        t.occurrenceMonth === row.occurrenceMonth &&
        countedMonthOf(t, calendar) === countedMonthOf(row, calendar),
    );
  if (other) throw refuse.conflict(CONFLICT_MESSAGES.automaticEntryExists);
}

/** `closedMonth` when one of `months` has a live close. */
function closedNotes(
  state: LocalState,
  months: readonly MonthKey[],
): { notes: TransactionNote[]; outcome: Note[] } {
  const closed = [...new Set(months)].filter((m) => isMonthClosedIn(state, m));
  return {
    notes: closed.length > 0 ? ["closedMonth"] : [],
    outcome: closed.map((month) => ({ code: "closedMonth", month })),
  };
}

/**
 * Whether a row typed since the first month's start is dated before it: the
 * balances given then already hold it, so it is stored before-Pocket and moves
 * none (its date corrected, it counts again). Null when that isn't the date's
 * to say, the row keeping its flag: no start, a row typed before it, or the
 * start's own rows (income received early).
 */
export function isLate(
  date: IsoDate,
  stored: (CountedRow & Pick<TxRow, "beforePocket">) | null,
  ctx: RowContext,
): boolean | null {
  const first = firstMonthOf(ctx.rules);
  if (!first) return null;
  const { at, day, later } = first.start;
  // It left the opening: it moves its balance whatever its date.
  if (stored && later.includes(stored.id)) return null;
  // An automatic entry's `createdAt` is its due date, not when it was logged.
  const since =
    stored === null ||
    (stored.source === "automatic"
      ? stored.beforePocket || isCounted(stored, ctx)
      : Date.parse(stored.createdAt) > Date.parse(at));
  return since ? date < day : null;
}

/** What a transaction write answers: the writes, the route's response and the notes. */
export type TransactionWrite = {
  writes: LedgerWrites;
  response: TransactionResponse;
  notes: Note[];
  /** The row as written (or found unchanged). */
  row: TxRow;
};

/**
 * PUT transactions/:id as a rule. New rows are `source: "manual"`, not
 * before-Pocket, with no occurrence month; edits keep those three, save that
 * a row dated before the first month's start is before-Pocket (`isLate`). `today`
 * bounds the date (a correction passes its adjustment's own date).
 */
export function upsertTransactionIn(
  state: LocalState,
  id: Id,
  body: TransactionUpsert,
  ctx: CommandContext,
  today: IsoDate = ctx.today,
  // Activity can preserve a manually reduced repayment through a correction,
  // split or Undo. The pot's availability and the purchase remain hard caps.
  repaymentLimit: Cents = body.amount,
): TransactionWrite {
  const rules = ledgerRequireRules(state);
  const stored = storedTransaction(state, id);
  checkPots(state, body, stored);
  const notes: TransactionNote[] = [];
  const outcome: Note[] = [];

  let lineId = body.lineId;
  if (lineId !== null && state.get("line", lineId) === null) {
    lineId = null;
    notes.push("lineGone");
    outcome.push({ code: "lineGone", transactionId: id });
  }

  if (
    stored?.type === "transfer" &&
    body.type !== "transfer" &&
    ledgerPendingTransfers(state).some(
      (p) =>
        p.transferTransactionId === id &&
        p.doneAt !== null &&
        p.deletedAt === null,
    )
  ) {
    throw refuse.conflict(ERROR_MESSAGES.invalid);
  }
  // No future dates, except the one a row already has (a correction dated on
  // an account's later starting date stays editable).
  if (body.date > today && stored?.date !== body.date) {
    throw refuse.invalid(VALIDATION_MESSAGES.futureDate);
  }

  const calendar = ledgerCalendar(state, rules);
  const late = isLate(body.date, stored, calendar);
  const values = {
    type: body.type,
    amount: body.amount,
    date: body.date,
    countsFor: countedMonthOf(
      {
        countsFor: body.countsFor ?? null,
        date: body.date,
        lineId,
        accountId: body.accountId,
      },
      calendar,
    ),
    accountId: body.accountId,
    potId: body.potId,
    toAccountId: body.toAccountId,
    toPotId: body.toPotId,
    lineId,
    description: body.description,
    name: body.name,
    emoji: body.emoji,
    paidFromPotId: body.paidFromPotId,
    beforePocket: late ?? stored?.beforePocket ?? false,
    clientOpId: body.clientOpId ?? null,
  } satisfies Partial<TxRow>;
  const into = values.countsFor;
  const payment = planPotPayment(
    state,
    id,
    { ...body, amount: Math.min(body.amount, repaymentLimit) },
    stored,
    into,
    ctx,
    late === true,
  );
  values.paidFromPotId = payment.paidFromPotId;

  // The accounts it names exist (the legacy foreign keys: 404).
  // Historical rows retain their accounts, even after archival. A new
  // payment or a reassignment must choose a live account on each side.
  for (const key of ["accountId", "toAccountId"] as const) {
    const accountId = values[key];
    if (accountId === null) continue;
    const account = state.get("account", accountId);
    if (!account) throw refuse.notFound();
    if (
      account.archivedAt !== null &&
      (stored?.[key] !== accountId || stored.deletedAt !== null)
    ) {
      throw refuse.invalid(SCHEMA_MESSAGES.archivedTransfer);
    }
  }

  const tags = resolveTags(state, body.tags, ctx);
  let row: TxRow;
  let changed: boolean;
  if (!stored) {
    row = {
      id,
      createdAt: ctx.now,
      updatedAt: ctx.now,
      ...values,
      tags: tags.ids,
      source: "manual",
      occurrenceMonth: null,
      deletedAt: null,
    };
    changed = true;
  } else {
    const differs = (Object.keys(values) as (keyof typeof values)[]).some(
      (k) => values[k] !== stored[k],
    );
    changed =
      differs || stored.deletedAt !== null || !sameTags(stored.tags, tags.ids);
    row = changed
      ? {
          ...stored,
          ...values,
          tags: tags.ids,
          deletedAt: null,
          updatedAt: ctx.now,
        }
      : stored;
  }

  const writes = new LedgerWrites();
  if (changed) {
    checkAutomaticOccurrence(state, row);
    writes.put(...tags.writes, rowWrite("transaction", row));
  }
  writes.put(...payment.writes);
  // A deleted transfer brought back by this write closes again what it closed.
  if (stored?.deletedAt != null && body.type === "transfer") {
    writes.put(...closeAgainBy(state, id, ctx));
  }
  writes.put(...closedMonthEditWrites(state, stored, row, ctx));

  const closed = closedNotes(
    state,
    [row, stored].flatMap((r) =>
      r && isCounted(r, calendar) ? [countedMonthOf(r, calendar)] : [],
    ),
  );
  notes.push(...closed.notes);
  outcome.push(...closed.outcome);

  const after = ledgerWithWrites(state, writes.list(), ctx);
  return {
    writes,
    response: { transaction: transactionOf(after, row), notes },
    notes: outcome,
    row,
  };
}

/** Sets or clears `deletedAt`; a repeat changes nothing. 404 when the row doesn't exist. */
export function setTransactionDeletedIn(
  state: LocalState,
  id: Id,
  deleted: boolean,
  ctx: CommandContext,
): TransactionWrite {
  const rules = ledgerRequireRules(state);
  const stored = storedTransaction(state, id);
  if (!stored) throw refuse.notFound();
  const writes = new LedgerWrites();
  let row = stored;
  if ((stored.deletedAt !== null) !== deleted) {
    const deletedAt = deleted ? ctx.now : null;
    // Restored: its repays deleted with it come back, if the pot still can.
    const paidFromPotId =
      stored.deletedAt === null
        ? stored.paidFromPotId
        : restoreRepays(state, stored, stored.deletedAt, writes, ctx);
    row = { ...stored, deletedAt, paidFromPotId, updatedAt: ctx.now };
    checkAutomaticOccurrence(state, row);
    writes.put(rowWrite("transaction", row));
    if (deletedAt !== null) {
      // Its undone repay goes with it, at the same time; a done one stays.
      writes.put(
        ...repaysOf(state, id)
          .filter((r) => r.deletedAt === null && r.doneAt === null)
          .map((r) => rowWrite("pendingTransfer", softDeleted(r, deletedAt))),
        ...reopenDoneBy(state, id, ctx),
      );
    } else {
      writes.put(...closeAgainBy(state, id, ctx));
    }
  }
  writes.put(...closedMonthEditWrites(state, stored, row, ctx));
  const calendar = ledgerCalendar(state, rules);
  const closed = closedNotes(
    state,
    isCounted(row, calendar) ? [countedMonthOf(row, calendar)] : [],
  );
  const after = ledgerWithWrites(state, writes.list(), ctx);
  return {
    writes,
    response: { transaction: transactionOf(after, row), notes: closed.notes },
    notes: closed.outcome,
    row,
  };
}

const done = (w: TransactionWrite) => ({
  writes: w.writes.list(),
  result: w.response,
  notes: w.notes,
});

export const transactionCommands: CommandHandlers<
  "transaction.upsert" | "transaction.delete" | "transaction.restore"
> = {
  "transaction.upsert": (state, command, ctx) =>
    ledgerOutcome(() =>
      done(upsertTransactionIn(state, command.id, command.body, ctx)),
    ),
  "transaction.delete": (state, command, ctx) =>
    ledgerOutcome(() =>
      done(setTransactionDeletedIn(state, command.id, true, ctx)),
    ),
  "transaction.restore": (state, command, ctx) =>
    ledgerOutcome(() =>
      done(setTransactionDeletedIn(state, command.id, false, ctx)),
    ),
};
