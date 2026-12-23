// Test kit for the ledger commands' tests (commands-ledger lane, Tasks
// L1–L3): a one-device store in memory. It runs a command as the store will
// (parse, run, apply every write at once, a fresh clock per write, last
// write wins on merge), and reads the figures the services' tests read.
// Not a test file itself.
//
// The world is the seed's (`stateFromWorld`) plus novembre's rows, with the
// closed months before novembre aligned to their rows: late changes are
// derived from every closed month, so each must recompute to its snapshot,
// and novembre to its snapshot −12 € (the 12 € added after its close), the
// late change the legacy world stored. A world made here: no legacy baseline
// on its closes and no legacy `lateChange` carry record (which would give the
// derived carry its id and times, `lateEntry`).

import { ERROR_MESSAGES } from "../api/errors";
import type { DueItem, LeftToSpend } from "../api/months";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { accountBalance, loanRemaining, potBalance } from "../engine/balances";
import { closePreview, closeSnapshot } from "../engine/close";
import { novembreTransactions } from "../engine/close.testkit";
import { dueItems, leftToSpend } from "../engine/month";
import { potCovered } from "../engine/pots";
import type { MonthInput } from "../engine/types";
import { exampleWorld as W } from "../fixtures/example-world";
import {
  fixtureRecord,
  recordsFromWorld,
  stateFromRecords,
} from "../fixtures/state-from-world";
import { parseRecord, potOrderOf, RECORD_VERSION } from "../local/records";
import type { LocalRecord, LocalState } from "../local/types";
import { materializeAutomatic } from "./automatic";
import { closedMonthEditsOf } from "./closed-edits";
import {
  ledgerMonthInput,
  ledgerPendingTransfers,
  ledgerRules,
  ledgerTransactions,
  transactionRowOf,
  withBaseline,
} from "./late-changes";
import { runCommand } from "./run";
import { transactionOf } from "./transactions";
import type {
  CommandContext,
  CommandInput,
  CommandOutcome,
  CommandType,
  RecordWrite,
  ResultOf,
} from "./types";

export const DEVICE_A = "0193a5b2-7c00-7000-8000-00000000000a" as Id;
export const DEVICE_B = "0193a5b2-7c00-7000-8000-00000000000b" as Id;

export const OCT = "2026-10" as MonthKey;
export const NOV = "2026-11" as MonthKey;
export const DEC = "2026-12" as MonthKey;
export const JAN = "2027-01" as MonthKey;

const key = (r: { kind: string; id: string }) => `${r.kind}:${r.id}`;

/** The seed's records with novembre's rows, earlier closed months aligned. */
export function worldRecords(): LocalRecord[] {
  const records = [
    ...recordsFromWorld(W).filter(
      (r) =>
        !(
          r.kind === "carriedEntry" &&
          (r.data as { reason: string } | null)?.reason === "lateChange"
        ),
    ),
    ...novembreTransactions({ electricite: true }).map((t) =>
      fixtureRecord("transaction", { ...t, tags: [] }),
    ),
  ];
  const state = stateFromRecords(records);
  // Every close recomputes to its snapshot (novembre less its 12 €): no
  // legacy baseline left (`legacyBaselines`, which the seed's own closes need).
  const aligned = state.all("monthClose").map((c) =>
    fixtureRecord("monthClose", {
      ...withBaseline(c, undefined),
      snapshot:
        c.month < NOV
          ? closeSnapshot(closePreview(ledgerMonthInput(state, c.month), []))
          : c.snapshot,
    }),
  );
  return [...records, ...aligned];
}

/** _Hors plan_ as Home's summary counts it (`unplannedOf`, months service). */
function unplannedOf(input: MonthInput) {
  const lineIds = new Set(input.lines.map((l) => l.id));
  let amount = 0;
  let count = 0;
  for (const tx of input.transactions) {
    if (tx.deletedAt !== null) continue;
    if (tx.lineId !== null && lineIds.has(tx.lineId)) continue;
    if ((tx.countsFor ?? "") !== input.month) continue;
    if (tx.type === "expense") {
      const uncovered = tx.amount - potCovered(tx, input.pendingTransfers);
      if (uncovered <= 0) continue;
      amount += uncovered;
      count += 1;
    } else if (tx.type === "refund") {
      amount -= tx.amount;
    }
  }
  return { amount, count };
}

/** A device's store in memory. */
export class Ledger {
  readonly records = new Map<string, LocalRecord>();
  today: IsoDate;
  readonly deviceId: Id;
  private ms: number;
  private ids = 0;
  private ticks = 0;

  constructor(
    records: readonly LocalRecord[] = worldRecords(),
    opts: { today?: IsoDate; deviceId?: Id; start?: string } = {},
  ) {
    for (const r of records) this.records.set(key(r), r);
    this.today = opts.today ?? W.today;
    this.deviceId = opts.deviceId ?? DEVICE_A;
    this.ms = Date.parse(opts.start ?? "2026-12-10T18:00:00.000Z");
  }

  /** Another device with the same records (as after a sync). */
  fork(deviceId: Id): Ledger {
    const other = new Ledger([...this.records.values()], {
      today: this.today,
      deviceId,
      start: new Date(this.ms).toISOString(),
    });
    return other;
  }

  get state(): LocalState {
    return stateFromRecords([...this.records.values()]);
  }

  /** A fresh id, unique to this device. */
  newId(): Id {
    this.ids += 1;
    const device = this.deviceId.slice(-4);
    return `0193a5b2-7c00-7000-8000-${device}${this.ids.toString(16).padStart(8, "0")}` as Id;
  }

  /** The context of the next command: a second later than the last. */
  ctx(): CommandContext {
    this.ms += 1000;
    return {
      today: this.today,
      now: new Date(this.ms).toISOString(),
      deviceId: this.deviceId,
      newId: () => this.newId(),
    };
  }

  private nextHlc(): string {
    this.ticks += 1;
    return `${String(this.ms).padStart(13, "0")}-${(this.ticks % 0x10000)
      .toString(16)
      .padStart(4, "0")}-${this.deviceId}`;
  }

  /** Runs a command; its writes land at once when it succeeds. */
  run<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ): CommandOutcome<ResultOf<T>> {
    const ctx = this.ctx();
    const out = runCommand<T>(this.state, command, ctx);
    if ("writes" in out) this.apply(out.writes, ctx.now);
    return out;
  }

  /** The result of a command that must succeed. */
  ok<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ): ResultOf<T> {
    const out = this.run<T>(command);
    if ("error" in out) {
      throw new Error(`${command.type}: ${out.error} ${out.message}`);
    }
    return out.result;
  }

  /** The refusal of a command that must fail; checks it wrote nothing. */
  refused<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ): { error: string; message: string } {
    const before = new Map(this.records);
    const out = this.run<T>(command);
    if (!("error" in out)) throw new Error(`${command.type} succeeded`);
    if (before.size !== this.records.size) throw new Error("it wrote");
    return out;
  }

  /** Applies writes as the store does: parsed, stamped, last write wins. */
  apply(writes: readonly RecordWrite[], now: string): void {
    for (const w of writes) {
      const prev = this.records.get(key(w));
      const hlc = w.zeroClock
        ? `0000000000000-0000-${this.deviceId}`
        : this.nextHlc();
      if (prev && prev.hlc >= hlc) continue;
      const deletedAt =
        w.data === null ? (prev?.deletedAt ?? now) : (w.deletedAt ?? null);
      // A purge keeps no data.
      let data: unknown =
        w.data === null ? (w.purge ? null : (prev?.data ?? null)) : w.data;
      // As store-core's `recordFor`: a tombstone's row carries its deletedAt.
      if (
        deletedAt !== null &&
        data !== null &&
        typeof data === "object" &&
        "deletedAt" in data
      ) {
        data = { ...data, deletedAt };
      }
      const parsed = parseRecord({
        kind: w.kind,
        id: w.id,
        v: RECORD_VERSION[w.kind],
        potOrder: potOrderOf(prev),
        hlc,
        deletedAt,
        data,
      });
      if (!parsed.ok) {
        throw new Error(
          `${w.kind} ${w.id}: ${parsed.reason} ${JSON.stringify(w.data)}`,
        );
      }
      this.records.set(key(w), parsed.record);
    }
  }

  /** Another device's records, merged per record: the higher clock wins. */
  receive(records: Iterable<LocalRecord>): void {
    for (const r of records) {
      const prev = this.records.get(key(r));
      if (!prev || r.hlc > prev.hlc) this.records.set(key(r), r);
    }
  }

  /** Two devices synced both ways. */
  static sync(a: Ledger, b: Ledger): void {
    const fromA = [...a.records.values()];
    a.receive(b.records.values());
    b.receive(fromA);
  }

  /** Another day: today, and the clock the writes are stamped with. */
  at(day: IsoDate): void {
    this.today = day;
    this.ms = Math.max(this.ms, Date.parse(`${day}T09:00:00.000Z`));
  }

  /** The automatic entries due by today, written (as the store does at launch). */
  materialize(): number {
    const writes = materializeAutomatic(this.state, this.today);
    this.apply(writes, new Date(this.ms).toISOString());
    return writes.filter((w) => w.kind === "transaction").length;
  }

  input(month: MonthKey): MonthInput {
    return ledgerMonthInput(this.state, month);
  }

  /** Home's figures for `month` today, automatic entries logged first (the summary route). */
  summary(month: MonthKey = DEC): {
    figures: LeftToSpend;
    due: DueItem[];
    unplanned: { amount: number; count: number };
  } {
    this.materialize();
    const input = this.input(month);
    return {
      figures: leftToSpend(input, this.today),
      due: dueItems(input, this.today),
      unplanned: unplannedOf(input),
    };
  }

  /** The transaction as the routes answer it, deleted or not; null when gone. */
  tx(id: Id): Transaction | null {
    const state = this.state;
    const row = transactionRowOf(state.record("transaction", id));
    return row ? transactionOf(state, row) : null;
  }

  /** Every transaction the engine reads (live and soft-deleted). */
  transactions(): Transaction[] {
    return ledgerTransactions(this.state);
  }

  pending(id: Id): PendingTransfer {
    const row = ledgerPendingTransfers(this.state).find((p) => p.id === id);
    if (!row) throw new Error(`No pending transfer ${id}`);
    return row;
  }

  /** Every potRepay of the expense, deleted ones included, oldest first. */
  repaysOf(id: Id): PendingTransfer[] {
    return ledgerPendingTransfers(this.state).filter(
      (p) => p.sourceTransactionId === id && p.kind === "potRepay",
    );
  }

  /** The live, undone pending transfers, oldest first (GET transfers/pending). */
  listPending(): PendingTransfer[] {
    return ledgerPendingTransfers(this.state).filter(
      (p) => p.doneAt === null && p.deletedAt === null,
    );
  }

  accountBalance(id: Id): number {
    const state = this.state;
    const account = state.record("account", id)?.data;
    if (!account) throw new Error(`No account ${id}`);
    const txs = ledgerTransactions(state);
    return account.kind === "loan"
      ? loanRemaining(account, txs, state.all("line"))
      : accountBalance(account, txs);
  }

  potBalance(id: Id): { balance: number; owedBack: number } {
    const state = this.state;
    const pot = state.get("pot", id);
    if (!pot) throw new Error(`No pot ${id}`);
    const start = state.record("account", pot.accountId)?.data?.startingDate;
    if (!start) throw new Error(`No account for pot ${id}`);
    return potBalance(
      pot,
      ledgerTransactions(state),
      ledgerPendingTransfers(state),
      start,
    );
  }

  /** The closed-month log as [month, kind, transaction], oldest first, every month. */
  log(): [MonthKey, string, Id | null][] {
    return this.state
      .all("closedMonthEdit")
      .sort((a, b) =>
        a.createdAt === b.createdAt
          ? a.id < b.id
            ? -1
            : 1
          : a.createdAt < b.createdAt
            ? -1
            : 1,
      )
      .map((e) => [e.month, e.kind, e.transactionId]);
  }

  /** The log as the close screen reads it for `months`. */
  logOf(months: MonthKey[]): [MonthKey, string, Id | null][] {
    return closedMonthEditsOf(this.state, months).map((e) => [
      e.month,
      e.kind,
      e.transactionId,
    ]);
  }

  /** Replaces records' data directly (a fixture change, not a command). */
  edit<K extends LocalRecord["kind"]>(
    kind: K,
    id: Id,
    patch: Record<string, unknown>,
  ): void {
    const prev = this.records.get(`${kind}:${id}`);
    if (!prev?.data) throw new Error(`No ${kind} ${id}`);
    this.records.set(
      `${kind}:${id}`,
      fixtureRecord(kind, { ...prev.data, ...patch } as never) as LocalRecord,
    );
  }

  /** Adds or replaces records directly (a fixture change). */
  put(...records: LocalRecord[]): void {
    for (const r of records) this.records.set(key(r), r);
  }

  /** Removes records (as if never written: a fixture change). */
  drop(kind: LocalRecord["kind"], id: Id): void {
    this.records.delete(`${kind}:${id}`);
  }

  rules() {
    return ledgerRules(this.state);
  }
}

export const NOT_FOUND = ERROR_MESSAGES.not_found;
