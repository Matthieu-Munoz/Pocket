// Test harness for the commands and the bundles (lane commands-plan): an
// in-memory store that runs commands and applies their writes as the store
// will (each write parsed by its kind's schema, a null write a tombstone that
// keeps its data). Not a test file; only tests import it.
import { runCommand } from "../commands/run";
import type {
  CommandContext,
  CommandInput,
  CommandOutcome,
  CommandType,
  RecordWrite,
  ResultOf,
} from "../commands/types";
import type { Id, IsoDate } from "../domain/primitives";
import { addMonths, budgetMonthOf } from "../engine/calendar";
import { automaticToLog } from "../engine/month";
import {
  FIXTURE_DEVICE_ID,
  recordsFromWorld,
  stateFromRecords,
  type WorldRows,
} from "../fixtures/state-from-world";
import { type DataOf, parseRecord, RECORD_VERSION } from "../local/records";
import type {
  IsoDateTime,
  LocalRecord,
  LocalState,
  RecordKind,
} from "../local/types";
import { firstOpenMonth, monthInputFor } from "./month-input";
import { rulesOf, settingsOrDefault } from "./support";

/** A repeatable context: ids `0193a5b2-7c00-7000-8000-<counter>`. */
export function testContext(
  today: IsoDate,
  now: IsoDateTime = `${today}T18:00:00.000Z`,
  deviceId: Id = FIXTURE_DEVICE_ID,
): CommandContext {
  let n = 0;
  return {
    today,
    now,
    deviceId,
    newId: () =>
      `0193a5b2-7c00-7000-8000-${(n++).toString(16).padStart(12, "0")}` as Id,
  };
}

/** Applies writes to records as the store does; throws on a write its schema refuses. */
export function applyWrites(
  records: Map<string, LocalRecord>,
  writes: readonly RecordWrite[],
  ctx: Pick<CommandContext, "now" | "deviceId">,
  clock: () => string,
): void {
  for (const w of writes) {
    const key = `${w.kind}:${w.id}`;
    const before = records.get(key);
    const hlc = w.zeroClock ? `0000000000000-0000-${ctx.deviceId}` : clock();
    const tombstone = w.data === null || w.deletedAt !== undefined;
    const parsed = parseRecord({
      kind: w.kind,
      id: w.id,
      v: RECORD_VERSION[w.kind],
      hlc,
      deletedAt: tombstone ? (w.deletedAt ?? ctx.now) : null,
      data:
        w.data === null && w.purge ? null : (w.data ?? before?.data ?? null),
    });
    if (!parsed.ok) {
      throw new Error(`write ${key} refused: ${parsed.reason}`);
    }
    records.set(key, parsed.record);
  }
}

/** A whole transaction record's data: an expense of 1,00 € on `accountId` unless told otherwise. */
export function txRow(
  fields: Partial<DataOf<"transaction">> & { id: Id; accountId: Id },
): DataOf<"transaction"> {
  return {
    type: "expense",
    amount: 100,
    date: "2026-12-05" as IsoDate,
    countsFor: null,
    potId: null,
    toAccountId: null,
    toPotId: null,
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
    clientOpId: null,
    createdAt: "2026-12-05T10:00:00.000Z",
    updatedAt: "2026-12-05T10:00:00.000Z",
    ...fields,
  };
}

/** An in-memory store over a world (or nothing), with a clock that moves. */
export class TestStore {
  readonly records = new Map<string, LocalRecord>();
  ctx: CommandContext;
  private tick = 0;

  constructor(
    world?: WorldRows | null,
    today: IsoDate = "2026-12-10" as IsoDate,
  ) {
    this.ctx = testContext(today);
    if (world) {
      for (const r of recordsFromWorld(world)) {
        this.records.set(`${r.kind}:${r.id}`, r);
      }
    }
  }

  get state(): LocalState {
    return stateFromRecords([...this.records.values()]);
  }

  /** Moves today (and now, to that day's 18:00 UTC) for the next commands. */
  at(today: IsoDate, now: IsoDateTime = `${today}T18:00:00.000Z`): this {
    const newId = this.ctx.newId;
    this.ctx = { ...this.ctx, today, now, newId };
    return this;
  }

  /** Runs a command; applies its writes when it succeeds. */
  run<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ): CommandOutcome<ResultOf<T>> {
    const outcome = runCommand(this.state, command, this.ctx);
    if ("writes" in outcome) this.apply(outcome.writes);
    return outcome;
  }

  /** Runs a command that must succeed and answers its result. */
  ok<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ): ResultOf<T> {
    const outcome = this.run(command);
    if ("error" in outcome) {
      throw new Error(`${command.type}: ${outcome.error} ${outcome.message}`);
    }
    return outcome.result;
  }

  apply(writes: readonly RecordWrite[]): void {
    applyWrites(this.records, writes, this.ctx, () => {
      this.tick += 1;
      return `${String(1_800_000_000_000 + this.tick).padStart(13, "0")}-0000-${this.ctx.deviceId}`;
    });
  }

  /** Puts rows straight in, as a test's insert does. */
  put<K extends RecordKind>(kind: K, ...rows: unknown[]): void {
    this.apply(
      rows.map((data) => ({
        kind,
        id: (data as { id: Id }).id,
        data,
      })) as RecordWrite[],
    );
  }

  get<K extends RecordKind>(kind: K, id: Id) {
    return this.state.get(kind, id);
  }

  all<K extends RecordKind>(kind: K) {
    return this.state.all(kind);
  }
}

/**
 * What the store's `automatic.materialize` writes before a screen reads (the
 * service's `ensureAutomaticLogged`): the automatic entries due by `today`,
 * from the first open month to today's. TEST ONLY, and without a pot-paid
 * bill's repay: TODO(merge lf/commands-ledger, Task L2) use
 * `materializeAutomatic` once it lands.
 */
export function logAutomaticForTest(store: TestStore, today: IsoDate): void {
  const rules = rulesOf(store.state);
  if (rules.length === 0) return;
  const fallback = settingsOrDefault(store.state).defaultAccountId;
  const current = budgetMonthOf(today, rules);
  let n = 0;
  for (
    let month = firstOpenMonth(store.state, rules);
    month <= current;
    month = addMonths(month, 1)
  ) {
    for (const e of automaticToLog(monthInputFor(store.state, month), today)) {
      const accountId = e.accountId ?? fallback;
      if (accountId === null) continue;
      if (e.type === "transfer" && e.toAccountId === null) continue;
      store.put(
        "transaction",
        txRow({
          id: `0193a5b2-7c00-7000-8000-0000000a${(n++).toString(16).padStart(4, "0")}` as Id,
          type: e.type,
          amount: e.amount,
          date: e.date,
          countsFor: e.occurrenceMonth,
          accountId,
          toAccountId: e.toAccountId,
          toPotId: e.toPotId,
          lineId: e.lineId,
          paidFromPotId: e.paidFromPotId,
          source: "automatic",
          occurrenceMonth: e.occurrenceMonth,
          createdAt: store.ctx.now,
          updatedAt: store.ctx.now,
        }),
      );
    }
  }
}
