// The local record store (design §7; plan, Decisions: spike 2): merge,
// outbox, quarantine, cursor, the sealed snapshot and the serial command
// queue, over a platform's `PersistenceAdapter`.
//
// The store keeps every record decrypted in memory after `open` and loads
// them from the sealed snapshot plus the journal rows written since (or the
// whole journal when the snapshot can't serve). Every change runs on one
// serial queue and lands in one adapter commit before memory changes, so a
// failed commit leaves both as they were. The adapter only ever sees sealed
// rows.
import { CONFLICT_MESSAGES, ERROR_MESSAGES } from "../api/errors";
import { BLOB_MAX_BYTES } from "../api/relay";
import { runCommand } from "../commands/run";
import { lineGoneNotes } from "../commands/transactions";
import type {
  CommandContext,
  CommandInput,
  CommandOutcome,
  CommandType,
  Note,
  RecordWrite,
  ResultOf,
} from "../commands/types";
import { openRecord, sealRecord, slotOf } from "../crypto/envelope";
import type { CryptoProvider, PocketKeys } from "../crypto/types";
import { addDays, type Id, type IsoDate, idSchema } from "../domain/primitives";
import { compareHlc, hlcNow, hlcReceive, hlcZero, originOf } from "./hlc";
import {
  compareAge,
  compareVersions,
  isPurged,
  mergeRecord,
  purgeIsFinal,
  repaired,
  restamped,
} from "./merge";
import {
  type DataOf,
  hlcSchema,
  parseRecord,
  potOrderOf,
  RECORD_VERSION,
} from "./records";
import {
  CAUGHT_UP_MS,
  MAX_CLOCK_AHEAD_MS,
  newPass,
  type PullPass,
} from "./replication";

export { CAUGHT_UP_MS, MAX_CLOCK_AHEAD_MS } from "./replication";

import { openSnapshot, sealSnapshot } from "./snapshot";
import {
  type AsideCount,
  type CarriedRows,
  type HeldClock,
  type Hlc,
  type IsoDateTime,
  type LocalRecord,
  type LocalState,
  type PersistenceAdapter,
  type QuarantinedRow,
  type QuarantineReason,
  type RawRecord,
  RECORD_KINDS,
  type RecordKind,
  type SealedRow,
  type StoreCommit,
  type StoredState,
  type StoreMeta,
} from "./types";

/**
 * A clock that counts from the device's start, deep sleep included, that no
 * setting moves, and which start it was (Android's `elapsedRealtime` and
 * `BOOT_COUNT`).
 */
export type BootClock = { elapsedMs: number; boot: number };

/** What the store reads from its platform: the wall clock, today and new ids. */
export type StoreContext = {
  pocketId: Id;
  deviceId: Id;
  /** Wall-clock ms, corrected by `StoreMeta.clockOffsetMs` by the store. */
  wallMs: () => number;
  /** Clock read from the latest relay response and its monotonic age. */
  relayNow?: () => number | null;
  /** The since-boot clock, where the platform has one (`anchorClock`); null when it can't be read. */
  bootClock?: () => BootClock | null;
  /**
   * Today in Europe/Paris at `correctedWallMs`: the wall clock plus the
   * relay's offset (`StoreMeta.clockOffsetMs`), so a device clock set to 2030
   * can't date a command in 2030 once the relay's `Date` is known (R4).
   * With no offset known (Cloud Sync off, before the first pull) it is the
   * device's own clock.
   */
  today: (correctedWallMs: number) => IsoDate;
  newId: () => Id;
  /** As `LocalStore.setRepairsAllowed`; false when absent. */
  repairsAllowed?: boolean;
};

/**
 * Called after every change to the state, with the notes it brought (a
 * conflict). `more`: the change is one page of a pull with more to come, so
 * a screen can wait for the last one (Y7). `cause` is `clock` when the store
 * only stamped records again after a clock correction: the rows wait for the
 * next sync, and the change itself never starts one.
 */
export type StoreListener = (
  notes: readonly Note[],
  more: boolean,
  cause?: "clock",
) => void;

/** The typed words that allow `wipe` (design §8.3, §8.5). */
export type WipeConfirmation = "SUPPRIMER" | "RECOMMENCER";

/** How long the store stays idle before it rewrites the snapshot (spike 2). */
export const SNAPSHOT_IDLE_MS = 2_000;
/** A tombstone keeps its data this long (undo, restore), then only id, clock and deletedAt. */
export const TOMBSTONE_DATA_DAYS = 30;

/**
 * What the relay's `Date` is worth: whole seconds, and the time its answer
 * took. A corrected clock this close to it is right.
 */
const CLOCK_TOLERANCE_MS = 5_000;
/**
 * How far a relay date may be from what this device knows of the time. A
 * date further away is not used until the device's clock agrees or the
 * person confirms it (`LocalStore.doubtedDate`, `confirmDate`).
 */
export const CLOCK_JUMP_MS = 48 * 3_600_000;
/** A right anchor is written again only after this long (one commit a minute at most). */
const ANCHOR_KEPT_MS = 60_000;
/**
 * How long the store remembers the `seq` each of its pushes got
 * (`StoreMeta.pushed`). A home that hasn't pulled for longer is refused as
 * not caught up by the server anyway; the memory only covers the minutes a
 * pull's answer may not have reached it.
 */
export const PUSHED_KEPT_MS = 30 * 86_400_000;
/**
 * How many plan moves the store remembers by their id (`StoreMeta.movesDone`).
 * A repeat comes from the sheet that sent the move, moments later.
 */
export const MOVES_KEPT = 20;
/**
 * Rows this key can't open that the store keeps, at most: beyond, a new one
 * is left out (the relay still has it, and a new key's store pulls it all
 * again). Records a newer app wrote are always kept.
 */
export const UNREAD_KEPT = 1_000;

// The shared package has no DOM or Node types: the timers it uses, read at
// call time (a test's fake timers replace them).
type Timers = {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};
const timers = globalThis as unknown as Timers;

const hex = (b: Uint8Array): string =>
  Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const keyOf = (kind: RecordKind, id: Id) => `${kind}:${id}`;
const byId = (a: LocalRecord, b: LocalRecord) =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const isLive = (r: LocalRecord) => r.deletedAt === null && r.data !== null;
const millisOf = (hlc: Hlc) => Number(hlc.slice(0, 13));

/** `last` past `remote`, a clock read without its record; one further ahead than the relay takes moves nothing. */
const heard = (last: Hlc, remote: Hlc, wall: number): Hlc =>
  millisOf(remote) - wall > MAX_CLOCK_AHEAD_MS || compareHlc(remote, last) <= 0
    ? last
    : hlcReceive(last, remote, wall);

/** What the since-boot clock counted since the anchor; null with none, or in another boot. */
function sinceAnchorOf(
  anchor: HeldClock["clockAnchor"],
  at: BootClock | null,
): number | null {
  if (!anchor || at?.boot !== anchor.boot) return null;
  const since = at.elapsedMs - anchor.elapsedMs;
  return since >= 0 ? since : null;
}

/**
 * What `clock` says when the device's clocks read `wall` and `at`: in the
 * anchor's boot, the relay's time plus what that clock counted since; after
 * a restart, the wall clock plus the kept offset, never before the anchor;
 * with no anchor, the wall clock plus the offset.
 */
function clockAt(
  { clockAnchor: anchor, clockOffsetMs }: HeldClock,
  wall: number,
  at: BootClock | null,
): number {
  if (!anchor) return wall + clockOffsetMs;
  const since = sinceAnchorOf(anchor, at);
  if (since !== null) return anchor.serverMs + since;
  return Math.max(wall + clockOffsetMs, anchor.serverMs);
}

/** The same clock counted from the device's clocks as they read now. */
function tied(clock: HeldClock, wall: number, at: BootClock | null): HeldClock {
  const serverMs = clockAt(clock, wall, at);
  return {
    clockOffsetMs: serverMs - wall,
    clockAnchor: at ? { serverMs, ...at } : null,
  };
}

/** A plan move's client id, when it has one. Read before the command is checked. */
const moveIdOf = (command: CommandInput): Id | undefined =>
  command.type === "plan.move"
    ? (command.body?.id as Id | undefined)
    : undefined;

type Opened =
  | { ok: true; record: LocalRecord; raw: RawRecord }
  /** `raw`: the record, when this key opens it in its own slot. */
  | { ok: false; reason: QuarantineReason; raw?: RawRecord };

type RunOptions = {
  beforeRun?: () =>
    | Extract<CommandOutcome<never>, { error: unknown }>
    | undefined;
  beforeEmit?: () => void;
};

/** A merge's outcome, applied to memory only once its commit has landed. */
type Plan = {
  records: Map<string, LocalRecord>;
  put: Map<string, SealedRow>;
  outboxPut: Map<string, SealedRow>;
  outboxDelete: Map<string, Uint8Array>;
  quarantinePut: Map<string, QuarantinedRow>;
  quarantineDelete: Map<string, Uint8Array>;
  notes: Note[];
  lastHlc: Hlc;
  /** `StoreMeta.unreadRows` as this page leaves it. */
  unreadRows: NonNullable<StoreMeta["unreadRows"]>;
  /** The journal by slot, read once for the plan when it is needed. */
  journal?: Promise<Map<string, SealedRow>>;
  /** The records in memory by slot, once for the plan. */
  bySlot?: Promise<Map<string, LocalRecord>>;
};

/** How far before an unreadable row it is read again from: its neighbours show whether this device opens rows at all. */
const RECHECK_BACK = 50;

/** A row's record kept aside, when this key opens it. */
type AsideRecord = { raw: RawRecord; reason: QuarantineReason };

export class LocalStore {
  private readonly records = new Map<RecordKind, Map<Id, LocalRecord>>();
  private readonly sorted = new Map<RecordKind, LocalRecord[]>();
  private readonly outbox = new Map<string, SealedRow>();
  private readonly quarantine = new Map<string, QuarantinedRow>();
  /** The clock of each outbox row `pending` handed out, by slot. */
  private readonly inFlight = new Map<string, Hlc>();
  /**
   * Slots the relay said lost to a newer version, with its clock: a conflict
   * note when it arrives. The outbox row stays, unsent, until that version is
   * read here (`resolveSuperseded`).
   */
  private readonly superseded = new Map<string, Hlc>();
  private readonly slots = new Map<string, Uint8Array>();
  /** The first answer of each move run since the open, by its id (`movesDone`'s, at most). */
  private readonly moves = new Map<Id, ResultOf<"plan.move">>();
  /** `StoreMeta.unreadRows` as the open found it, until one pull read them again: each is answered once at most. */
  private earlierUnread: NonNullable<StoreMeta["unreadRows"]>;
  private repairsAllowed: boolean;
  private readonly listeners = new Set<StoreListener>();
  private queue: Promise<unknown> = Promise.resolve();
  private storeMeta: StoreMeta;
  private savedCursor: number;
  private planVersion = 0;

  /** This launch only. A committed pull or backup can change what is due
   * without changing the day, the last sync time or the local outbox. */
  get receivedPlanVersion(): number {
    return this.planVersion;
  }
  private journalSeq: number;
  /** The journal seq the snapshot on disk includes (-1: none usable). */
  private snapshotSeq = -1;
  private idleTimer: unknown = null;
  private closed = false;
  private paused = false;

  /** Drain accepted commands, then guard a destructive transition against
   * new edits until it either completes or gives the store back. */
  async withWritesPaused<T>(work: () => Promise<T>): Promise<T> {
    if (this.closed || this.paused) throw new Error("store: unavailable");
    this.paused = true;
    try {
      await this.settled();
      return await work();
    } finally {
      this.paused = false;
    }
  }
  private readonly view: LocalState;

  // Plain fields, no parameter properties: Node's type stripping (the E2E
  // runner) refuses them.
  private readonly adapter: PersistenceAdapter;
  private readonly provider: CryptoProvider;
  private readonly keys: PocketKeys;
  private readonly ctx: StoreContext;

  private constructor(
    adapter: PersistenceAdapter,
    provider: CryptoProvider,
    keys: PocketKeys,
    ctx: StoreContext,
    stored: StoredState,
  ) {
    this.adapter = adapter;
    this.provider = provider;
    this.keys = keys;
    this.ctx = ctx;
    this.storeMeta = stored.meta ?? {
      pocketId: ctx.pocketId,
      deviceId: ctx.deviceId,
      epoch: keys.epoch,
      lastHlc: hlcZero(ctx.deviceId),
      clockOffsetMs: 0,
      lastPulledAt: null,
      tombstonesWipedOn: null,
    };
    // A saved clock that isn't one is made again, past the rows held here.
    if (!hlcSchema.safeParse(this.storeMeta.lastHlc).success) {
      const lastHlc = [...stored.rows, ...stored.outbox]
        .filter(({ hlc }) => hlcSchema.safeParse(hlc).success)
        .reduce(
          (last, { hlc }) => heard(last, hlc, ctx.wallMs()),
          hlcZero(ctx.deviceId),
        );
      this.storeMeta = { ...this.storeMeta, lastHlc };
    }
    this.earlierUnread = { ...this.storeMeta.unreadRows };
    this.repairsAllowed = ctx.repairsAllowed === true;
    this.savedCursor = stored.cursor;
    this.journalSeq = stored.journalSeq;
    for (const row of stored.outbox) this.outbox.set(hex(row.slot), row);
    for (const row of stored.quarantine) {
      this.quarantine.set(hex(row.slot), row);
    }
    this.view = this.makeView();
  }

  /**
   * Opens the store: the snapshot and the journal rows after it, or the whole
   * journal when the snapshot is missing, of another epoch or record
   * versions, or fails its tag (then a new snapshot is written at the idle,
   * after the open resolves). Rows in
   * quarantine are read again (an update may read them now). A store of
   * another Pocket is refused, never wiped.
   */
  static async open(
    adapter: PersistenceAdapter,
    provider: CryptoProvider,
    keys: PocketKeys,
    ctx: StoreContext,
  ): Promise<LocalStore> {
    const stored = await adapter.open();
    if (stored.meta && stored.meta.pocketId !== ctx.pocketId) {
      throw new Error("store: this store belongs to another Pocket");
    }
    const store = new LocalStore(adapter, provider, keys, ctx, stored);
    await store.load(stored);
    return store;
  }

  /** The decrypted records, live reads sorted by id. */
  get state(): LocalState {
    return this.view;
  }

  /** The relay's `seq` pulled up to, as saved. */
  get cursor(): number {
    return this.savedCursor;
  }

  /**
   * Whether rows that can't be opened may be answered: `confirmed &&
   * allUpdated` of `POST devices/key`, both and nothing else. Until the
   * relay knows this store's key as the Pocket's, this key may be the one
   * that is out of date; until every device has updated, one may still
   * compare records by their clock alone, without `origin`.
   */
  setRepairsAllowed(allowed: boolean): void {
    this.repairsAllowed = allowed;
  }

  /**
   * Where the next pull starts: the cursor, or before a row an earlier
   * session couldn't open and that may be answered now. One pull reads those
   * again per session.
   */
  get pullFrom(): number {
    let from = this.savedCursor;
    if (!this.repairsAllowed) return from;
    for (const [h, row] of Object.entries(this.storeMeta.unreadRows ?? {}))
      if (this.earlierUnread[h]?.hlc === row.hlc)
        from = Math.min(from, Math.max(0, row.from - RECHECK_BACK));
    return from;
  }

  /**
   * The meta, its `clockOffsetMs` as of now: whoever adds it to the device's
   * clock (the screens' today, the runner) reads the store's corrected clock,
   * the one that dates its commands and stamps its records.
   */
  get meta(): Readonly<StoreMeta> {
    if (!this.storeMeta.clockAnchor) return this.storeMeta;
    const wall = this.ctx.wallMs();
    const clockOffsetMs = this.correctedAt(wall, this.bootNow()) - wall;
    return { ...this.storeMeta, clockOffsetMs };
  }

  /**
   * Whether this copy has pulled to the end once: what it holds is the
   * Pocket, not half of it (design §7.4). Kept across launches and across a
   * clock correction, which forgets only the pull's time (`lastPulledAt`).
   */
  get firstPullDone(): boolean {
    return (
      this.storeMeta.pulledOnce === true || this.storeMeta.lastPulledAt !== null
    );
  }

  /** What shows the relay that this store's key is held (`PocketKeys.proof`): sent with each push. */
  get relayProof(): string {
    return this.keys.proof;
  }

  /**
   * The relay's time now, when its date is too far from what this device
   * knows to be used (`CLOCK_JUMP_MS`); null otherwise. The corrected clock
   * then stays as it was. It goes when a date agrees again or with
   * `confirmDate`.
   */
  get doubtedDate(): number | null {
    const doubt = this.storeMeta.clockDoubt;
    if (!doubt) return null;
    const [wall, at] = [this.ctx.wallMs(), this.bootNow()];
    const relay = clockAt(doubt, wall, at);
    return this.sureOf(relay, wall, at) ? null : relay;
  }

  /**
   * Rows that couldn't be read (decrypt, schema, version): kept, counted in
   * the sync status. Not those of a later key, which a rotation under way
   * uploads: this device gets that key, and reads them, or pairs.
   */
  get quarantineCount(): number {
    let count = 0;
    for (const q of this.quarantine.values()) if (!this.isLater(q)) count++;
    return count;
  }

  private isLater(row: SealedRow): boolean {
    return row.epoch > this.keys.epoch;
  }

  /** `quarantineCount`'s rows, by kind and reason, for a screen to name them. */
  asideCounts(): Promise<AsideCount[]> {
    return this.enqueue(async () => {
      const counts = new Map<string, AsideCount>();
      for (const row of this.quarantine.values()) {
        if (this.isLater(row)) continue;
        const { reason } = row;
        const kind = (await this.rawOf(row))?.kind ?? null;
        const key = `${reason}:${kind}`;
        const count = counts.get(key)?.count ?? 0;
        counts.set(key, { kind, reason, count: count + 1 });
      }
      return [...counts.values()];
    });
  }

  /** The outbox's rows: this device's changes the relay hasn't taken yet. */
  get outboxCount(): number {
    return this.outbox.size;
  }

  /**
   * Runs one command after the previous ones (serial), applies its writes
   * atomically. `beforeRun` can refuse it synchronously in its turn, after
   * earlier writes have landed and before the command reads the state.
   * `beforeEmit` runs just before the listeners are told of
   * this command's change (never when it is refused or changes nothing): a
   * caller counting its own writes counts them as the screens see them,
   * not before a change queued ahead of it.
   *
   * A `plan.move` whose id already ran writes nothing (R2): it answers the
   * first run's result, which undo needs, or, once the store has been opened
   * again, `conflict` with `CONFLICT_MESSAGES.moveDone`.
   *
   * `automatic.materialize` runs until nothing is due, one saved pass after
   * another; `beforeRun` and `beforeEmit` are called for each.
   */
  async run<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
    options: RunOptions = {},
  ): Promise<CommandOutcome<ResultOf<T>>> {
    let wrote = 0;
    const pass = () => {
      wrote = 0;
      return this.runOnce<T>(command, options, (rows) => {
        wrote = rows;
      });
    };
    let outcome = await pass();
    if (command.type !== "automatic.materialize") return outcome;
    // A long catch-up lands pass by pass, each saved before the next, with
    // room between two for the person's own commands.
    type Logged = ResultOf<"automatic.materialize">;
    let logged = 0;
    while (!("error" in outcome)) {
      const result = outcome.result as Logged;
      // A pass that wrote nothing would find the same work again.
      if (!result.more || wrote === 0) {
        if (logged === 0 && !result.more) return outcome;
        const total: Logged = { logged: logged + result.logged };
        return { ...outcome, result: total as ResultOf<T> };
      }
      logged += result.logged;
      outcome = await pass();
    }
    return outcome;
  }

  private runOnce<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
    options: RunOptions,
    onWritten: (rows: number) => void,
  ): Promise<CommandOutcome<ResultOf<T>>> {
    if (this.paused)
      return Promise.resolve({
        error: "conflict",
        message: CONFLICT_MESSAGES.changedRecord,
      });
    return this.enqueue(async () => {
      // A bill can arrive one page before its payment override. Logging
      // between pages would freeze the default amount under the same id.
      // Check inside the queue so an earlier page commit cannot race us.
      // Nor on a date the relay contradicts: an entry logged early stays.
      if (
        command.type === "automatic.materialize" &&
        (this.storeMeta.pullIncomplete || this.dateMayBeAhead())
      ) {
        return { error: "conflict", message: CONFLICT_MESSAGES.changedRecord };
      }
      const refusal = options.beforeRun?.();
      if (refusal) return refusal;
      const moveId = moveIdOf(command);
      const repeated = moveId && this.moveDone(moveId);
      if (repeated) return repeated as CommandOutcome<ResultOf<T>>;
      const wall = this.wallNow();
      const now = new Date(wall).toISOString() as IsoDateTime;
      const cmdCtx: CommandContext = {
        today: this.ctx.today(wall),
        now,
        deviceId: this.ctx.deviceId,
        newId: this.ctx.newId,
      };
      const outcome = runCommand<T>(this.view, command, cmdCtx);
      if ("error" in outcome) return outcome;

      const writes = new Map<string, RecordWrite>();
      for (const w of outcome.writes) writes.set(keyOf(w.kind, w.id), w);
      const real = [...writes.values()].some((w) => !w.zeroClock);
      const hlc = real
        ? hlcNow(this.storeMeta.lastHlc, wall, this.ctx.deviceId)
        : this.storeMeta.lastHlc;

      const records: LocalRecord[] = [];
      for (const w of writes.values()) {
        const before = this.recordOf(w.kind, w.id);
        const record = this.recordFor(w, before, now, hlc);
        if (!record) {
          return { error: "invalid", message: ERROR_MESSAGES.invalid };
        }
        // A real write is newer than anything this device has seen; only a
        // zero-clock materialization or a write over a purged row can lose.
        // The materialization is simply not needed; the write over a purged
        // row is refused, never dropped in silence.
        if (before && compareVersions(record, before) <= 0) {
          if (w.zeroClock) continue;
          return { error: "not_found", message: ERROR_MESSAGES.not_found };
        }
        records.push(record);
      }

      const rows = await Promise.all(records.map((r) => this.seal(r)));
      // Refuse the whole command before persisting a permanently unpushable row.
      if (rows.some((row) => row.blob.length > BLOB_MAX_BYTES)) {
        return { error: "invalid", message: ERROR_MESSAGES.invalid };
      }
      if (rows.length > 0) {
        const meta: Partial<StoreMeta> = {
          lastHlc: hlc,
          ...(moveId
            ? {
                movesDone: [...(this.storeMeta.movesDone ?? []), moveId].slice(
                  -MOVES_KEPT,
                ),
              }
            : {}),
        };
        await this.adapter.commit({ put: rows, outboxPut: rows, meta });
        onWritten(rows.length);
        this.journalSeq += rows.length;
        this.storeMeta = { ...this.storeMeta, ...meta };
        if (moveId) {
          this.moves.set(moveId, outcome.result as ResultOf<"plan.move">);
          for (const id of this.moves.keys()) {
            if (!meta.movesDone?.includes(id)) this.moves.delete(id);
          }
        }
        rows.forEach((row, i) => {
          this.setRecord(records[i] as LocalRecord);
          this.outbox.set(hex(row.slot), row);
        });
        this.scheduleSnapshot();
      }
      if (rows.length > 0 || outcome.notes.length > 0) {
        try {
          options.beforeEmit?.();
        } catch {
          // The caller's count never breaks the write.
        }
        this.emit(outcome.notes);
      }
      return outcome;
    });
  }

  /** What a move's id that already ran answers; null for a new one. */
  private moveDone(id: Id): CommandOutcome<ResultOf<"plan.move">> | null {
    if (!this.storeMeta.movesDone?.includes(id)) return null;
    const result = this.moves.get(id);
    if (result) return { writes: [], result, notes: [] };
    return { error: "conflict", message: CONFLICT_MESSAGES.moveDone };
  }

  /** An outbox row the relay refused for a newer row this device hasn't read: it waits (`resolveSuperseded`). */
  private waits(h: string, row: SealedRow): boolean {
    const lost = this.superseded.get(h);
    return lost !== undefined && compareHlc(row.hlc, lost) < 0;
  }

  /**
   * How many outbox rows `pending` would hand out: the others wait, and
   * count in `outboxCount` only. Above 0 after a pull, that pull made some
   * ready: the runner syncs once more (the store emits then too). Never
   * loop on `outboxCount`, a waiting edit stays in it.
   */
  get toSend(): number {
    let n = 0;
    for (const [h, row] of this.outbox) if (!this.waits(h, row)) n++;
    return n;
  }

  /**
   * Up to `limit` outbox rows to push, one per record (its newest version).
   * Not those that wait for the row the relay holds over them (`toSend`).
   */
  pending(limit: number): SealedRow[] {
    // Drain ordinary changes even if the relay predates multipart recovery.
    const rows: SealedRow[] = [];
    let recovery: SealedRow | undefined;
    for (const [h, row] of this.outbox) {
      if (rows.length >= limit) break;
      if (this.waits(h, row)) continue;
      if (row.blob.length > BLOB_MAX_BYTES) recovery ??= row;
      else rows.push(row);
    }
    if (!rows.length && recovery) rows.push(recovery);
    for (const row of rows) this.inFlight.set(hex(row.slot), row.hlc);
    return rows;
  }

  /**
   * The relay took these slots, its answer's `seq` (`POST sync/changes`);
   * `superseded` lost to a newer version, pulled next with a conflict note:
   * they stay in the outbox until this device has read that version
   * (`resolveSuperseded`), and the next clock is above it. A slot's outbox
   * row leaves only if it is still the version `pending` handed out: a write
   * made during the push stays. The `seq` of each slot taken is remembered
   * (`StoreMeta.pushed`, `keepOwnUnsent`).
   */
  acknowledge(
    slots: Uint8Array[],
    superseded: { slot: Uint8Array; hlc: Hlc }[],
    seq: number,
    receipt?: string,
  ): Promise<void> {
    return this.enqueue(async () => {
      const done = new Map<string, Uint8Array>();
      const lost = new Set(superseded.map((s) => hex(s.slot)));
      for (const slot of [...slots, ...superseded.map((s) => s.slot)]) {
        const h = hex(slot);
        const sent = this.inFlight.get(h);
        this.inFlight.delete(h);
        if (lost.has(h)) continue;
        if (sent !== undefined && this.outbox.get(h)?.hlc === sent) {
          done.set(h, slot);
        }
      }
      const now = this.wallNow();
      let { lastHlc } = this.storeMeta;
      for (const s of superseded) {
        this.superseded.set(hex(s.slot), s.hlc);
        lastHlc = heard(lastHlc, s.hlc, now);
      }
      if (done.size + lost.size === 0) return;
      const pushed: NonNullable<StoreMeta["pushed"]> = {};
      for (const [h, entry] of Object.entries(this.storeMeta.pushed ?? {})) {
        if (now - entry[1] < PUSHED_KEPT_MS) pushed[h] = entry;
      }
      for (const h of done.keys()) pushed[h] = [seq, now];
      const meta = {
        lastHlc,
        pushed,
        ...(receipt ? { pullReceipt: receipt } : {}),
      };
      await this.adapter.commit({
        outboxDelete: [...done.values()],
        meta,
      });
      for (const h of done.keys()) this.outbox.delete(h);
      this.storeMeta = { ...this.storeMeta, ...meta };
    });
  }

  /**
   * One pulled page: each row opened, checked and merged (the later edit
   * wins), an unreadable one quarantined; then one commit with the cursor in
   * it, so a pull cut mid-page resumes from the cursor saved before it. With
   * `complete` (the last page), the pull's time is saved and the snapshot
   * rewritten.
   *
   * `pass` is the pull the page belongs to (`PullSession`); alone, a page is
   * one from the cursor.
   */
  applyPulled(
    rows: SealedRow[],
    cursor: number,
    opts: {
      complete?: boolean;
      receipt?: string;
      reconcile?: ReadonlyMap<string, Hlc>;
      pass?: PullPass;
    } = {},
  ): Promise<void> {
    return this.enqueue(async () => {
      const pass = opts.pass ?? newPass(this.savedCursor);
      const plan = await this.absorb(rows, "relay", undefined, pass);
      if (opts.complete) await this.resolveSuperseded(plan);
      // The relay was restored. Fill holes from *all* readable versions,
      // including other devices' acknowledged rows and deletion markers.
      // Keep original clocks. A racing newer remote write still wins.
      if (opts.reconcile) {
        const holes: LocalRecord[] = [];
        for (const kind of RECORD_KINDS) {
          for (const local of this.records.get(kind)?.values() ?? []) {
            const h = hex(await this.slotFor(kind, local.id));
            if (
              plan.put.has(h) ||
              this.outbox.has(h) ||
              this.quarantine.has(h) ||
              plan.quarantinePut.has(h)
            )
              continue;
            const remote = opts.reconcile.get(h);
            if (remote === undefined || compareHlc(local.hlc, remote) > 0)
              holes.push(local);
          }
        }
        for (const row of await this.sealAgain(holes))
          plan.outboxPut.set(hex(row.slot), row);
      }
      const pulledAt = opts.complete
        ? (new Date(this.wallNow()).toISOString() as IsoDateTime)
        : undefined;
      await this.commitPlan(plan, {
        cursor,
        meta: {
          lastHlc: plan.lastHlc,
          ...(opts.receipt ? { pullReceipt: opts.receipt } : {}),
          ...(opts.complete === false && {
            pullIncomplete: true,
            pulledOnce: this.firstPullDone,
            lastPulledAt: null,
          }),
          ...(pulledAt && {
            lastPulledAt: pulledAt,
            pulledOnce: true,
            ...(this.storeMeta.pullIncomplete && { pullIncomplete: false }),
          }),
        },
      });
      this.savedCursor = cursor;
      if (opts.complete && pass.recheck) this.earlierUnread = {};
      this.notifyMerge(plan, !opts.complete);
      if (opts.complete) await this.snapshotNow();
      else if (plan.put.size > 0) this.scheduleSnapshot();
    });
  }

  /**
   * An already opened file is one merge. No prefix may survive a failure
   * or be visible to automatic entries. A file says nothing about what the
   * relay has received, or how far an overlapping pull has progressed.
   */
  applyBackup(
    rows: readonly SealedRow[],
    onChecked?: (count: number) => void,
  ): Promise<void> {
    return this.enqueue(async () => {
      const plan = await this.absorb(rows, "backup", onChecked);
      await this.commitPlan(plan, { meta: { lastHlc: plan.lastHlc } });
      this.notifyMerge(plan, false);
      if (plan.put.size > 0) this.scheduleSnapshot();
    });
  }

  private notifyMerge(plan: Plan, more: boolean): void {
    for (const { kind } of plan.records.values()) {
      if (
        kind === "line" ||
        kind === "lineOverride" ||
        kind === "account" ||
        kind === "monthStartRule" ||
        kind === "settings" ||
        kind === "monthClose" ||
        kind === "firstMonth"
      ) {
        this.planVersion++;
        break;
      }
    }
    if (plan.put.size > 0 || plan.outboxPut.size > 0 || plan.notes.length > 0) {
      plan.notes.push(...lineGoneNotes(this.view, [...plan.records.values()]));
      this.emit(plan.notes, more);
    }
  }

  subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Wipes the data of tombstones deleted 30 days or more before `today` (id,
   * clock and deletedAt kept), on this device only; how many.
   *
   * A purged row of a random-id kind beats every later version (merge.ts),
   * so with Cloud Sync on the wipe runs only when the store is caught up: a
   * complete pull within `CAUGHT_UP_MS`. Otherwise a restore another device
   * made while this one was offline would be destroyed everywhere. Not caught
   * up, it wipes nothing and leaves `tombstonesWipedOn` as it was, so the
   * next run (after a pull) tries again. `localOnly` (Cloud Sync off: one
   * device, nothing to pull) skips the check.
   */
  wipeTombstoneData(
    today: IsoDate,
    opts: { localOnly?: boolean } = {},
  ): Promise<number> {
    return this.enqueue(async () => {
      if (!opts.localOnly && !this.caughtUp()) return 0;
      if (this.dateMayBeAhead()) return 0;
      const cutoff = addDays(today, -TOMBSTONE_DATA_DAYS);
      const wiped: LocalRecord[] = [];
      for (const kind of RECORD_KINDS) {
        for (const r of this.records.get(kind)?.values() ?? []) {
          if (
            r.deletedAt !== null &&
            r.data !== null &&
            r.deletedAt.slice(0, 10) <= cutoff
          ) {
            const { potOrder: _order, ...record } = r;
            wiped.push({ ...record, data: null } as LocalRecord);
          }
        }
      }
      const rows = await Promise.all(wiped.map((r) => this.seal(r)));
      await this.adapter.commit({
        ...(rows.length > 0 ? { put: rows } : {}),
        meta: { tombstonesWipedOn: today },
      });
      this.journalSeq += rows.length;
      this.storeMeta = { ...this.storeMeta, tombstonesWipedOn: today };
      for (const r of wiped) this.setRecord(r);
      if (wiped.length > 0) {
        this.scheduleSnapshot();
        this.emit([]);
      }
      return wiped.length;
    });
  }

  /**
   * Server time − device time (the relay's `Date` header, after a
   * `clock_skew`): new clocks use the corrected wall clock.
   *
   * A date too far from what this device knows (`sureOf`) corrects nothing:
   * it is kept as `doubtedDate`, and pulls and writes go on with the clock
   * as it was.
   *
   * The clock never goes backwards, so writes made while the device's clock
   * was ahead (set to 2030) would keep every later clock out of the relay's
   * reach. When the last clock is more than `MAX_CLOCK_AHEAD_MS` ahead of the
   * corrected wall clock, every record that far ahead, sent or not, is
   * stamped again from the corrected clock, in their order, above every other
   * record's clock, and waits in the outbox; the last clock comes back with
   * them. All in one commit; then a push goes through.
   *
   * A changed offset also forgets the last complete pull's time: it was read
   * on a clock now known wrong (a pull made while the clock read 2030 would
   * count as caught up for years), so tombstone data waits for the next
   * complete pull. `pulledOnce` keeps that a pull happened: the copy is
   * still the whole Pocket.
   *
   * For a device with no since-boot clock; `anchorClock` otherwise. An
   * anchor held (there is none on such a device) goes.
   */
  setClockOffset(ms: number): Promise<void> {
    return this.enqueue(async () => {
      const wall = this.ctx.wallMs();
      const sure = this.sureOf(wall + ms, wall, null);
      if (!sure) return this.doubtClock({ clockOffsetMs: ms }, wall, null);
      await this.correctClock(
        {
          clockOffsetMs: ms,
          ...(this.storeMeta.clockAnchor ? { clockAnchor: null } : {}),
        },
        wall + ms,
        ms !== this.storeMeta.clockOffsetMs,
        sure.base,
      );
    });
  }

  /**
   * The relay's time now, `serverMs`, tied to the since-boot clock: from
   * here the corrected clock counts on that clock and no longer on the wall
   * clock, so a clock set by hand offline moves nothing, the app killed and
   * reopened included (G-5). After a restart the offset kept with it
   * stands, never before the anchor's time. Otherwise as `setClockOffset`:
   * a date too far off is only kept aside, records stamped ahead are stamped
   * again, and a corrected clock that moved forgets the last pull's time.
   *
   * False, and nothing done, on a device with no since-boot clock. Cheap to
   * call with every `Date`: right and fresh, it writes nothing.
   */
  async anchorClock(serverMs: number): Promise<boolean> {
    // Read now: the queue may hold this a while, and `serverMs` is now's.
    const at = this.bootNow();
    if (!at) return false;
    const wall = this.ctx.wallMs();
    await this.enqueue(async () => {
      const clockOffsetMs = serverMs - wall;
      const clock = { clockOffsetMs, clockAnchor: { serverMs, ...at } };
      const sure = this.sureOf(serverMs, wall, at);
      if (!sure) return this.doubtClock(clock, wall, at);
      const moved =
        Math.abs(this.correctedAt(wall, at) - serverMs) > CLOCK_TOLERANCE_MS;
      const ahead =
        millisOf(this.storeMeta.lastHlc) > serverMs + MAX_CLOCK_AHEAD_MS;
      if (
        this.anchorFresh(clockOffsetMs, at) &&
        !moved &&
        !ahead &&
        !this.storeMeta.clockDoubt
      )
        return;
      await this.correctClock(clock, serverMs, moved, sure.base);
    });
    return true;
  }

  /**
   * The person says the relay's date is right (`doubtedDate`), the device's
   * clock wrong: it becomes the corrected clock. False when there is none to
   * confirm.
   */
  confirmDate(): Promise<boolean> {
    return this.enqueue(async () => {
      const doubt = this.storeMeta.clockDoubt;
      if (!doubt) return false;
      const [wall, at] = [this.ctx.wallMs(), this.bootNow()];
      const { clockOffsetMs, clockAnchor } = tied(doubt, wall, at);
      await this.correctClock(
        {
          clockOffsetMs,
          ...(clockAnchor || this.storeMeta.clockAnchor ? { clockAnchor } : {}),
        },
        wall + clockOffsetMs,
        true,
        null,
      );
      return true;
    });
  }

  /**
   * Whether the relay's time `serverMs` can be this device's, and the clock
   * later dates are measured from (`StoreMeta.clockBase`; null: this one).
   * It can when:
   *
   * - the device's clock agrees, within `CLOCK_JUMP_MS`;
   * - the corrected clock does, as it was last sure: many small steps never
   *   add up to a large one;
   * - it is earlier than the device's clock, and no record the relay has
   *   taken or sent is later: a clock set ahead. An earlier date logs and
   *   wipes nothing;
   * - the device's clock is behind the records themselves (reset by a flat
   *   battery), and the date is just past them.
   */
  private sureOf(
    serverMs: number,
    wall: number,
    at: BootClock | null,
  ): { base: HeldClock | null } | null {
    const near = (ms: number) => Math.abs(serverMs - ms) <= CLOCK_JUMP_MS;
    if (near(wall)) return { base: null };
    const base = this.storeMeta.clockBase ?? this.storeMeta;
    if (near(clockAt(base, wall, at))) return { base: tied(base, wall, at) };
    const newest = this.newestShared();
    if (newest !== null && newest > serverMs + MAX_CLOCK_AHEAD_MS) return null;
    if (serverMs < wall) return { base: null };
    return newest !== null &&
      wall < newest - CLOCK_JUMP_MS &&
      serverMs <= newest + CLOCK_JUMP_MS
      ? { base: null }
      : null;
  }

  /** The latest clock of the records the relay has taken or sent, ms; null with none. */
  private newestShared(): number | null {
    const unsent = new Set([...this.outbox.values()].map((row) => row.hlc));
    let newest = 0;
    for (const kind of RECORD_KINDS) {
      for (const r of this.records.get(kind)?.values() ?? []) {
        if (!unsent.has(r.hlc)) newest = Math.max(newest, millisOf(r.hlc));
      }
    }
    return newest || null;
  }

  /** The relay's date puts today earlier than this device does: nothing that can't be undone runs on it. */
  private dateMayBeAhead(): boolean {
    const relay = this.doubtedDate;
    return relay !== null && relay < this.wallNow();
  }

  /** Keeps a date that isn't sure aside (in its turn on the queue): the corrected clock stays as it is. */
  private async doubtClock(
    clock: HeldClock,
    wall: number,
    at: BootClock | null,
  ): Promise<void> {
    const held = this.storeMeta.clockDoubt;
    const gap = held
      ? Math.abs(clockAt(held, wall, at) - clockAt(clock, wall, at))
      : null;
    if (gap !== null && gap <= CLOCK_TOLERANCE_MS) return;
    await this.adapter.commit({ meta: { clockDoubt: clock } });
    this.storeMeta = { ...this.storeMeta, clockDoubt: clock };
    if (!held) this.emit([], false, "clock");
  }

  /**
   * Writes a clock correction (in its turn on the queue): `wall`, the time
   * now on the corrected clock; `moved`, whether that clock changed; `base`,
   * what `sureOf` measures from next.
   */
  private async correctClock(
    clock: HeldClock,
    wall: number,
    moved: boolean,
    base: HeldClock | null,
  ): Promise<void> {
    const limit = wall + MAX_CLOCK_AHEAD_MS;
    // The pull's time goes; that a pull happened stays (`firstPullDone`).
    const offset: Partial<StoreMeta> = {
      ...clock,
      ...(base || this.storeMeta.clockBase ? { clockBase: base } : {}),
      ...(this.storeMeta.clockDoubt ? { clockDoubt: null } : {}),
      ...(moved ? { lastPulledAt: null, pulledOnce: this.firstPullDone } : {}),
    };
    if (millisOf(this.storeMeta.lastHlc) <= limit) {
      await this.adapter.commit({ meta: offset });
      this.storeMeta = { ...this.storeMeta, ...offset };
      return;
    }

    const ahead: LocalRecord[] = [];
    // The floor: every clock this device holds but won't stamp again,
    // taken on this device's id.
    let floor = hlcZero(this.ctx.deviceId);
    for (const kind of RECORD_KINDS) {
      for (const r of this.records.get(kind)?.values() ?? []) {
        if (millisOf(r.hlc) > limit) ahead.push(r);
        else if (compareHlc(r.hlc, floor) > 0) floor = r.hlc;
      }
    }
    let last = hlcReceive(hlcZero(this.ctx.deviceId), floor, 0);
    const again: LocalRecord[] = [];
    const clocks: Hlc[] = [];
    for (const r of ahead.sort((a, b) => compareHlc(a.hlc, b.hlc))) {
      last = hlcNow(last, wall, this.ctx.deviceId);
      again.push(r);
      clocks.push(last);
    }
    const rows = await this.sealAgain(again, clocks);
    await this.adapter.commit({
      ...(rows.length > 0 ? { put: rows, outboxPut: rows } : {}),
      meta: { ...offset, lastHlc: last },
    });
    this.journalSeq += rows.length;
    this.storeMeta = { ...this.storeMeta, ...offset, lastHlc: last };
    rows.forEach((row, i) => {
      this.setRecord(restamped(again[i] as LocalRecord, row.hlc));
      this.outbox.set(hex(row.slot), row);
    });
    if (rows.length > 0) {
      this.scheduleSnapshot();
      this.emit([], false, "clock");
    }
  }

  /**
   * The app goes to the background: the corrected clock is kept as it is now
   * (`keepClock`), and the snapshot rewritten if anything changed.
   */
  background(): Promise<void> {
    this.clearIdle();
    return this.enqueue(async () => {
      await this.keepClock().catch(() => {
        // Kept at the next background or relay date; the snapshot still goes.
      });
      await this.snapshotNow();
    });
  }

  /**
   * Ties the corrected clock to the device's clocks again, as they read now:
   * a clock set by hand since the last relay date is then in the kept
   * offset, so a restart starts from the latest one (C-2). It moves nothing:
   * the corrected clock reads the same before and after.
   *
   * Only in the anchor's own boot, where the corrected clock is the relay's.
   * After a restart it is the wall clock's word plus the kept offset: tied to
   * the new boot it would stand even once the wall clock is put right.
   */
  private async keepClock(): Promise<void> {
    const at = this.bootNow();
    if (!at || this.sinceAnchor(at) === null) return;
    const wall = this.ctx.wallMs();
    const clock = tied(this.storeMeta, wall, at);
    if (this.anchorFresh(clock.clockOffsetMs, at)) return;
    const { clockBase, clockDoubt } = this.storeMeta;
    const meta = {
      ...clock,
      ...(clockBase ? { clockBase: tied(clockBase, wall, at) } : {}),
      ...(clockDoubt ? { clockDoubt: tied(clockDoubt, wall, at) } : {}),
    };
    await this.adapter.commit({ meta });
    this.storeMeta = { ...this.storeMeta, ...meta };
  }

  /** Resolves once every queued change has landed. */
  async settled(): Promise<void> {
    let seen: Promise<unknown>;
    do {
      seen = this.queue;
      await seen;
    } while (seen !== this.queue);
  }

  /** Stops the idle timer; the store isn't used after this. */
  close(): void {
    this.closed = true;
    this.clearIdle();
  }

  /**
   * Deletes every record, the outbox, the quarantine and the cursor, on this
   * device. Only with the typed confirmation the screens ask for.
   */
  wipe(confirmation: WipeConfirmation): Promise<void> {
    if (confirmation !== "SUPPRIMER" && confirmation !== "RECOMMENCER") {
      return Promise.reject(
        new Error("store: wipe needs its typed confirmation"),
      );
    }
    return this.enqueue(async () => {
      this.clearIdle();
      await this.adapter.wipe();
      this.records.clear();
      this.sorted.clear();
      this.outbox.clear();
      this.quarantine.clear();
      this.inFlight.clear();
      this.superseded.clear();
      this.savedCursor = 0;
      this.journalSeq = 0;
      this.snapshotSeq = -1;
      this.closed = true;
      this.emit([]);
    });
  }

  /**
   * Forgets the outbox: changes that can never be sent (Cloud Sync was
   * turned off elsewhere, design §8.3), deleted only with the typed
   * _SUPPRIMER_ the screen asks for. The records stay as they are on this
   * device. Resolves with how many changes went.
   */
  discardOutbox(confirmation: "SUPPRIMER"): Promise<number> {
    if (confirmation !== "SUPPRIMER") {
      return Promise.reject(
        new Error("store: discarding the outbox needs its typed confirmation"),
      );
    }
    return this.enqueue(async () => {
      const slots = [...this.outbox.values()].map((row) => row.slot);
      if (slots.length === 0) return 0;
      await this.adapter.commit({ outboxDelete: slots });
      this.outbox.clear();
      this.inFlight.clear();
      this.superseded.clear();
      this.emit([]);
      return slots.length;
    });
  }

  /**
   * Puts the changes this store sent and the relay took past `home.pulledSeq`
   * back in the outbox, as they are (same clock, so sending one again
   * changes nothing): Cloud Sync turned off from a device that isn't the
   * chosen home, which may not have pulled what this device sent before the
   * server deleted its copy (design §8.3, Review Focus 4). By push, not by
   * write: a change written offline long before reaches the relay when it
   * is pushed (`StoreMeta.pushed`, what this store sent, under whichever id
   * the device had then). `pulledSeq` is the home's position as
   * the server answered the turn-off (`HomeDevice.pulledSeq`). They count
   * as unsent: listed, exported, deleted only with SUPPRIMER. Resolves with
   * the outbox's size.
   */
  keepOwnUnsent(home: { pulledSeq: number }): Promise<number> {
    return this.enqueue(async () => {
      const pushed = this.storeMeta.pushed ?? {};
      const own: LocalRecord[] = [];
      for (const kind of RECORD_KINDS) {
        for (const r of this.records.get(kind)?.values() ?? []) {
          const slot = await this.slotFor(r.kind, r.id);
          const seq = pushed[hex(slot)]?.[0];
          if (seq === undefined || seq <= home.pulledSeq) continue;
          own.push(r);
        }
      }
      const rows = (await this.sealAgain(own)).filter(
        (row) => this.outbox.get(hex(row.slot))?.hlc !== row.hlc,
      );
      if (rows.length === 0) return this.outbox.size;
      await this.adapter.commit({ outboxPut: rows });
      for (const row of rows) this.outbox.set(hex(row.slot), row);
      this.emit([]);
      return this.outbox.size;
    });
  }

  /**
   * The records the outbox holds, as it holds them (its newest versions):
   * the plain export of the changes no relay has (design §8.3, _Exporter ces
   * modifications_). A row that no longer opens is left out.
   */
  unsentRecords(): Promise<LocalRecord[]> {
    return this.enqueue(async () => {
      const out: LocalRecord[] = [];
      for (const row of this.outbox.values()) {
        const opened = await this.openRow(row);
        if (opened.ok) out.push(opened.record);
      }
      return out;
    });
  }

  /** A copy of the rows `quarantineCount` counts (the backup file carries them, device-safety). */
  quarantined(): QuarantinedRow[] {
    return [...this.quarantine.values()]
      .filter((row) => !this.isLater(row))
      .map((row) => ({ ...row }));
  }

  /**
   * All this store holds, to start again under another key (`sealSeed`):
   * each record as its writer sealed it, the records a newer app wrote, and
   * the rows nothing here opens. Rows of a later epoch are left out: the
   * rotation put them on the relay, where the new key's store reads them.
   */
  carried(): Promise<CarriedRows> {
    return this.enqueue(async () => {
      const journal = await this.journalBySlot();
      const records: RawRecord[] = [];
      const fromMemory: string[] = [];
      for (const kind of RECORD_KINDS) {
        for (const r of this.records.get(kind)?.values() ?? []) {
          const h = hex(await this.slotFor(kind, r.id));
          const row = journal.get(h);
          const opened = row?.hlc === r.hlc ? await this.openRow(row) : null;
          if (opened?.ok) records.push(opened.raw);
          else {
            fromMemory.push(`${r.kind}:${r.id}`);
            records.push(r as unknown as RawRecord);
          }
        }
      }
      const aside: CarriedRows["aside"] = [];
      const unread: QuarantinedRow[] = [];
      for (const row of this.quarantine.values()) {
        if (this.isLater(row)) continue;
        const record = await this.rawOf(row);
        if (record) aside.push({ record, reason: row.reason });
        else unread.push({ ...row });
      }
      const unsent: string[] = [];
      for (const row of this.outbox.values()) {
        const { raw } = await this.openRow(row);
        if (raw) unsent.push(`${raw.kind}:${raw.id}`);
      }
      const meta = { ...this.storeMeta };
      return { records, aside, unread, unsent, fromMemory, meta };
    });
  }

  // --- open ------------------------------------------------------------------

  private async load(stored: StoredState): Promise<void> {
    let rows = stored.rows;
    let fromSnapshot = false;
    if (stored.snapshot) {
      try {
        const records = await openSnapshot(
          this.provider,
          this.keys,
          this.ctx.pocketId,
          stored.snapshot,
        );
        if (records) {
          for (const r of records) this.setRecord(r);
          this.snapshotSeq = stored.snapshot.journalSeq;
          fromSnapshot = true;
        }
      } catch {
        // A snapshot that fails its tag or its format: rebuilt below.
      }
    }
    if (!fromSnapshot) {
      this.records.clear();
      this.sorted.clear();
      // Without a snapshot (or one at seq 0) the open's rows are already the
      // whole journal; otherwise they're only those after it.
      if ((stored.snapshot?.journalSeq ?? 0) > 0) {
        rows = await this.adapter.readJournal(0);
      }
    }

    // The journal holds what this device validated and merged; a row that
    // no longer reads (an app downgrade) goes to quarantine like a pulled one.
    const quarantinePut: QuarantinedRow[] = [];
    for (const row of rows) {
      const opened = await this.openRow(row);
      if (!opened.ok) {
        quarantinePut.push({ ...row, reason: opened.reason });
        continue;
      }
      this.slots.set(keyOf(opened.record.kind, opened.record.id), row.slot);
      const before = this.recordOf(opened.record.kind, opened.record.id);
      this.setRecord(
        before ? mergeRecord(before, opened.record) : opened.record,
      );
    }

    // Quarantined rows, read again: those that read now merge as pulled.
    const replacements = new Map<string, QuarantinedRow>();
    for (const q of quarantinePut) {
      const slot = hex(q.slot);
      const held = replacements.get(slot) ?? this.quarantine.get(slot);
      const aside = held ? await this.rawOf(held) : null;
      const raw = await this.rawOf(q);
      // A record a newer app wrote stays over a row nothing opens.
      if (aside && !raw) continue;
      if (
        !held ||
        (aside && raw ? compareAge(raw, aside) : compareHlc(q.hlc, held.hlc)) >
          0
      )
        replacements.set(slot, q);
    }
    const retry = [...this.quarantine.values()].filter(
      (q) => !replacements.has(hex(q.slot)),
    );
    const plan = await this.absorb(retry, "quarantine");
    for (const [slot, q] of replacements) plan.quarantinePut.set(slot, q);

    const changed =
      !stored.meta ||
      plan.put.size + plan.quarantinePut.size + plan.quarantineDelete.size > 0;
    if (changed) {
      await this.commitPlan(plan, {
        meta: { ...this.storeMeta, lastHlc: plan.lastHlc },
      });
    }
    // A rebuilt snapshot is written at the idle, after the open: state ready
    // doesn't wait for sealing the whole state. Killed before then, the next
    // launch rebuilds from the journal again.
    if (!fromSnapshot || rows.length > 0 || plan.put.size > 0) {
      this.scheduleSnapshot();
    }
  }

  // --- merging ---------------------------------------------------------------

  /** Opens and checks a sealed row: decrypt, schema and version, its clock the row's. */
  private async openRow(row: SealedRow): Promise<Opened> {
    if (row.epoch !== this.keys.epoch) return { ok: false, reason: "decrypt" };
    let raw: unknown;
    try {
      raw = await openRecord(
        this.provider,
        this.keys,
        { pocketId: this.ctx.pocketId, slot: row.slot, hlc: row.hlc },
        row.blob,
      );
    } catch {
      return { ok: false, reason: "decrypt" };
    }
    const parsed = parseRecord(raw);
    const own = await this.recordIn(row, raw);
    if (!own)
      return { ok: false, reason: parsed.ok ? "schema" : parsed.reason };
    return parsed.ok
      ? { ok: true, record: parsed.record, raw: own }
      : { ...parsed, raw: own };
  }

  /** An opened row's record, when it is one, under the row's clock and in its own slot. */
  private async recordIn(
    row: SealedRow,
    raw: unknown,
  ): Promise<RawRecord | null> {
    if (typeof raw !== "object" || raw === null) return null;
    const { kind, id, hlc } = raw as Record<string, unknown>;
    if (typeof kind !== "string" || hlc !== row.hlc) return null;
    if (!idSchema.safeParse(id).success) return null;
    const slot =
      this.slots.get(keyOf(kind as RecordKind, id as Id)) ??
      (await slotOf(this.provider, this.keys, kind as RecordKind, id as Id));
    return hex(slot) === hex(row.slot) ? (raw as RawRecord) : null;
  }

  /** The record of a row kept aside, when this key opens it: it can be sealed again. */
  private async rawOf(row: QuarantinedRow): Promise<RawRecord | null> {
    if (row.reason === "decrypt") return null;
    const opened = await this.openRow(row);
    return opened.raw ?? null;
  }

  private async journalBySlot(): Promise<Map<string, SealedRow>> {
    const rows = await this.adapter.readJournal(0);
    return new Map(rows.map((row) => [hex(row.slot), row]));
  }

  /**
   * Records this store holds, sealed to be offered again, under a corrected
   * clock when `clocks` gives one. From the journal's own rows: fields a
   * newer app added to a record stay in it.
   */
  private async sealAgain(
    records: readonly LocalRecord[],
    clocks?: readonly Hlc[],
  ): Promise<SealedRow[]> {
    if (records.length === 0) return [];
    const journal = await this.journalBySlot();
    return Promise.all(
      records.map(async (record, i) => {
        const row = journal.get(
          hex(await this.slotFor(record.kind, record.id)),
        );
        const opened = row?.hlc === record.hlc ? await this.openRow(row) : null;
        const hlc = clocks?.[i];
        if (row && opened?.ok && !hlc) return row;
        const held = opened?.ok ? opened.raw : (record as unknown as RawRecord);
        return this.sealRaw(hlc ? restamped(held, hlc) : held);
      }),
    );
  }

  /**
   * Merges a relay page, a backup or retried quarantine rows into a plan.
   * The winner per record is `mergeRecord`'s. When the latest version here
   * has a clock below one the relay may hold (a purged row beating a later
   * edit, an edit made after the one a repair sent again), it goes back to
   * the relay above it (`sendAbove`), so the relay keeps it too. A record
   * kept aside that this version can't read counts as any other: nothing
   * older is sent over it. A row this key can't open may be answered
   * (`answerUnreadable`).
   */
  private async absorb(
    rows: readonly SealedRow[],
    source: "relay" | "backup" | "quarantine" = "relay",
    onChecked?: (count: number) => void,
    pass: PullPass = newPass(this.savedCursor),
  ): Promise<Plan> {
    const plan: Plan = {
      records: new Map(),
      put: new Map(),
      outboxPut: new Map(),
      outboxDelete: new Map(),
      quarantinePut: new Map(),
      quarantineDelete: new Map(),
      notes: [],
      lastHlc: this.storeMeta.lastHlc,
      unreadRows: { ...this.storeMeta.unreadRows },
    };
    const conflicts = new Set<string>();
    let checked = 0;
    const wall = this.wallNow();
    const unreadable: SealedRow[] = [];
    // Rows of a later key have their own room: a rotation uploads them all.
    const closed = { now: 0, later: 0 };
    const roomOf = (row: SealedRow) => (this.isLater(row) ? "later" : "now");
    for (const q of this.quarantine.values())
      if (q.reason === "decrypt") closed[roomOf(q)]++;
    for (const row of rows) {
      const h = hex(row.slot);
      const opened = await this.openRow(row);
      onChecked?.(++checked);
      const held = this.heldAside(plan, h);
      const aside = held ? await this.rawOf(held) : null;
      if (!opened.ok) {
        const { raw, reason } = opened;
        if (source === "relay" && row.epoch === this.keys.epoch) {
          // The next write of this record is stamped above it.
          plan.lastHlc = heard(plan.lastHlc, row.hlc, wall);
          if (reason === "decrypt") {
            pass.closed++;
            unreadable.push(row);
          } else pass.opened++;
        }
        let keep = source !== "quarantine";
        if (raw) keep &&= !aside || compareAge(raw, aside) >= 0;
        else if (held && held.reason !== "decrypt") keep = false;
        else if (held) keep &&= compareHlc(row.hlc, held.hlc) >= 0;
        else if (reason === "decrypt")
          keep &&= closed[roomOf(row)]++ < UNREAD_KEPT;
        if (keep) plan.quarantinePut.set(h, { ...row, reason });
        if (raw) {
          delete plan.unreadRows[h];
          const local =
            plan.records.get(keyOf(raw.kind as RecordKind, raw.id)) ??
            this.recordOf(raw.kind as RecordKind, raw.id);
          await this.settle(plan, row, local, local, wall);
        }
        continue;
      }
      if (source === "relay") pass.opened++;
      delete plan.unreadRows[h];
      // A readable version at least as new replaces the one in quarantine.
      if (
        held &&
        (aside
          ? compareAge(opened.raw, aside) >= 0
          : compareHlc(row.hlc, held.hlc) >= 0)
      ) {
        plan.quarantinePut.delete(h);
        if (this.quarantine.has(h)) plan.quarantineDelete.set(h, row.slot);
      }

      const incoming = opened.record;
      const key = keyOf(incoming.kind, incoming.id);
      // Avoid retaining a whole failed file in the slot cache. Imported
      // slots can be derived lazily, as when reopening a snapshot.
      if (source !== "backup") this.slots.set(key, row.slot);
      plan.lastHlc = hlcReceive(plan.lastHlc, row.hlc, wall);
      const local =
        plan.records.get(key) ?? this.recordOf(incoming.kind, incoming.id);
      const unsent = plan.outboxDelete.has(h)
        ? undefined
        : (plan.outboxPut.get(h) ?? this.outbox.get(h));

      const winner = local ? mergeRecord(local, incoming) : incoming;
      // Not the same edit, sent again under another clock.
      const another =
        originOf(local ?? unsent ?? incoming) !== originOf(incoming);
      if (winner !== local) {
        plan.records.set(key, winner);
        plan.put.set(h, row);
        if (unsent && compareHlc(unsent.hlc, incoming.hlc) <= 0) {
          // A newer backup version coalesces into the already pending
          // slot. Only the relay can acknowledge it.
          if (source === "backup") plan.outboxPut.set(h, row);
          else {
            plan.outboxPut.delete(h);
            plan.outboxDelete.set(h, row.slot);
          }
          // The person's unsent edit was replaced by a newer one.
          if (another) conflicts.add(key);
        }
        const lost = source === "backup" ? undefined : this.superseded.get(h);
        if (lost !== undefined && compareHlc(incoming.hlc, lost) >= 0) {
          if (another) conflicts.add(key);
          this.superseded.delete(h);
        }
      } else if (source !== "backup" && unsent && unsent.hlc === incoming.hlc) {
        // Our own version, back from the relay: it has it.
        plan.outboxDelete.set(h, row.slot);
      }
      await this.settle(plan, row, local, winner, wall);
    }
    for (const row of unreadable)
      await this.answerUnreadable(plan, row, wall, pass);
    for (const key of conflicts) {
      const r = plan.records.get(key);
      if (r) plan.notes.push({ code: "conflict", kind: r.kind, id: r.id });
    }
    return plan;
  }

  private heldAside(plan: Plan, h: string): QuarantinedRow | undefined {
    return (
      plan.quarantinePut.get(h) ??
      (plan.quarantineDelete.has(h) ? undefined : this.quarantine.get(h))
    );
  }

  /**
   * The latest version of a slot's record, as `plan` leaves it: the one read
   * here, or one kept aside. Null when there is none, or when the one kept
   * aside can't be compared: nothing is sent then.
   */
  private async latest(
    plan: Plan,
    h: string,
    record: LocalRecord | null,
  ): Promise<{ record: LocalRecord } | { aside: AsideRecord } | null> {
    const held = this.heldAside(plan, h);
    const raw = held ? await this.rawOf(held) : null;
    if (held && !raw && held.reason !== "decrypt") return null;
    const final = record && isPurged(record) && purgeIsFinal(record.kind);
    if (held && raw && !final && (!record || compareAge(raw, record) > 0))
      return { aside: { raw, reason: held.reason } };
    return record ? { record } : null;
  }

  /** After `row` met `before` and `winner` stands: the latest version goes above both when its clock is below one of them. */
  private async settle(
    plan: Plan,
    row: SealedRow,
    before: LocalRecord | null,
    winner: LocalRecord | null,
    wall: number,
  ): Promise<void> {
    const h = hex(row.slot);
    const best = await this.latest(plan, h, winner);
    if (!best) return;
    const top =
      before && compareHlc(before.hlc, row.hlc) > 0 ? before.hlc : row.hlc;
    const { hlc } = "aside" in best ? best.aside.raw : best.record;
    if (compareHlc(hlc, top) < 0)
      await this.sendAbove(plan, h, best, top, wall);
  }

  /**
   * Puts a version this store holds back on its way to the relay, under a
   * clock above `top` and with its edit's own (`repaired`). A record kept
   * aside goes as its writer sealed it, and stays aside.
   */
  private async sendAbove(
    plan: Plan,
    h: string,
    best: { record: LocalRecord } | { aside: AsideRecord },
    top: Hlc,
    wall: number,
  ): Promise<void> {
    if (compareHlc(plan.lastHlc, top) < 0)
      plan.lastHlc = hlcReceive(plan.lastHlc, top, wall);
    plan.lastHlc = hlcNow(plan.lastHlc, wall, this.ctx.deviceId);
    const raw =
      "aside" in best
        ? best.aside.raw
        : await this.rawHeld(plan, h, best.record);
    const sealed = await this.sealRaw(repaired(raw, plan.lastHlc));
    if ("aside" in best) {
      plan.quarantineDelete.delete(h);
      plan.quarantinePut.set(h, { ...sealed, reason: best.aside.reason });
    } else {
      const { record } = best;
      plan.records.set(
        keyOf(record.kind, record.id),
        repaired(record, plan.lastHlc),
      );
      plan.put.set(h, sealed);
    }
    this.superseded.delete(h);
    plan.outboxDelete.delete(h);
    plan.outboxPut.set(h, sealed);
  }

  /** A record as its writer sealed it, from the plan or the journal. */
  private async rawHeld(
    plan: Plan,
    h: string,
    record: LocalRecord,
  ): Promise<RawRecord> {
    const row = plan.put.get(h) ?? (await this.journalOf(plan)).get(h);
    const opened = row?.hlc === record.hlc ? await this.openRow(row) : null;
    return opened?.ok ? opened.raw : (record as unknown as RawRecord);
  }

  /**
   * A relay row of this key's epoch that it can't open, where this store
   * holds a version of the same record: that version goes back to the relay
   * above it, with its edit's own clock. An edit not sent yet too: sent
   * above a good row this device merely failed to open, it would cover a
   * newer one. Only when nothing on this device can be why it doesn't open,
   * all of these:
   * - the relay knows this key as the Pocket's and every device has updated
   *   (`setRepairsAllowed`);
   * - the row was there, the same, in an earlier session of the store
   *   (`StoreMeta.unreadRows`): one session may read badly from end to end;
   * - this device has just opened its own stored row of that record;
   * - another row of the same pull opened or, when there is no other, a row
   *   sealed here did.
   * Not above a clock the relay would refuse, and once per session: what
   * comes over the answer is a new row, for the next one. Otherwise nothing
   * is sent, the row stays aside, and an edit stays in the outbox.
   */
  private async answerUnreadable(
    plan: Plan,
    row: SealedRow,
    wall: number,
    pass: PullPass,
  ): Promise<void> {
    const h = hex(row.slot);
    const best = await this.latest(plan, h, await this.recordAt(plan, h));
    const known = plan.unreadRows[h];
    // Back with the same clock: the next session reads from its page on.
    const from =
      known?.hlc === row.hlc ? Math.max(known.from, pass.from) : pass.from;
    if (best || known) plan.unreadRows[h] = { hlc: row.hlc, from };
    if (!best) return;
    if (!this.repairsAllowed || this.earlierUnread[h]?.hlc !== row.hlc) return;
    const { hlc } = "aside" in best ? best.aside.raw : best.record;
    const older = compareHlc(hlc, row.hlc) <= 0;
    // Already on its way above that row.
    if (!older && this.outbox.has(h)) return;
    if (older && millisOf(row.hlc) - wall > MAX_CLOCK_AHEAD_MS) return;
    const raw =
      "aside" in best
        ? best.aside.raw
        : await this.rawStored(plan, h, best.record);
    if (!raw) return;
    const reads =
      pass.opened > 0 || (pass.closed === 1 && (await this.opensOwnSeal()));
    if (!reads) return;
    delete this.earlierUnread[h];
    delete plan.unreadRows[h];
    if (this.heldAside(plan, h)?.reason === "decrypt") {
      plan.quarantinePut.delete(h);
      if (this.quarantine.has(h)) plan.quarantineDelete.set(h, row.slot);
    }
    if (older) return this.sendAbove(plan, h, best, row.hlc, wall);
    plan.outboxDelete.delete(h);
    plan.outboxPut.set(h, await this.sealRaw(raw));
  }

  /** A record sealed and opened here and now: this device's crypto works. */
  private async opensOwnSeal(): Promise<boolean> {
    const { deviceId: id } = this.ctx;
    const hlc = hlcZero(id);
    const slot = await slotOf(this.provider, this.keys, "meta", id);
    const { pocketId } = this.ctx;
    const ctx = { pocketId, slot, hlc };
    const probe = { kind: "meta", id, hlc };
    try {
      const blob = await sealRecord(this.provider, this.keys, ctx, probe);
      const back = await openRecord(this.provider, this.keys, ctx, blob);
      return JSON.stringify(back) === JSON.stringify(probe);
    } catch {
      return false;
    }
  }

  /**
   * After a complete pull, the outbox rows the relay refused for a newer row
   * that didn't come as one this device reads: they wait, whoever wrote
   * them. A row leaves the outbox when the relay took it or when a version
   * read here beats it, one kept aside for a newer app included. That row
   * is noted for the next session, to be read again and, if it still
   * doesn't open, answered (`answerUnreadable`).
   */
  private async resolveSuperseded(plan: Plan): Promise<void> {
    for (const [h, lost] of [...this.superseded]) {
      const unsent = plan.outboxDelete.has(h)
        ? undefined
        : (plan.outboxPut.get(h) ?? this.outbox.get(h));
      if (!unsent || compareHlc(unsent.hlc, lost) > 0) {
        this.superseded.delete(h);
        continue;
      }
      const best = await this.latest(plan, h, await this.recordAt(plan, h));
      if (
        best &&
        "aside" in best &&
        compareHlc(best.aside.raw.hlc, lost) >= 0
      ) {
        plan.outboxPut.delete(h);
        plan.outboxDelete.set(h, unsent.slot);
        this.superseded.delete(h);
        continue;
      }
      // Not in this pull: the cursor is past it, so the next session starts over.
      const known = plan.unreadRows[h];
      if (!known || compareHlc(known.hlc, lost) < 0)
        plan.unreadRows[h] = { hlc: lost, from: 0 };
    }
  }

  private journalOf(plan: Plan): Promise<Map<string, SealedRow>> {
    plan.journal ??= this.journalBySlot();
    return plan.journal;
  }

  /** The record as this device's own stored row holds it, opened now; null when it doesn't open. */
  private async rawStored(
    plan: Plan,
    h: string,
    record: LocalRecord,
  ): Promise<RawRecord | null> {
    const row = (await this.journalOf(plan)).get(h);
    if (row?.hlc !== record.hlc) return null;
    const opened = await this.openRow(row);
    return opened.ok ? opened.raw : null;
  }

  /** The record this store reads in a slot, as `plan` leaves it. */
  private async recordAt(plan: Plan, h: string): Promise<LocalRecord | null> {
    for (const r of plan.records.values())
      if (hex(await this.slotFor(r.kind, r.id)) === h) return r;
    plan.bySlot ??= this.recordsBySlot();
    return (await plan.bySlot).get(h) ?? null;
  }

  private async recordsBySlot(): Promise<Map<string, LocalRecord>> {
    const bySlot = new Map<string, LocalRecord>();
    for (const kind of RECORD_KINDS)
      for (const r of this.records.get(kind)?.values() ?? [])
        bySlot.set(hex(await this.slotFor(kind, r.id)), r);
    return bySlot;
  }

  /** One adapter commit for a plan, then memory. */
  private async commitPlan(
    plan: Plan,
    extra: Pick<StoreCommit, "cursor" | "meta">,
  ): Promise<void> {
    const before = JSON.stringify(this.storeMeta.unreadRows ?? {});
    const meta =
      JSON.stringify(plan.unreadRows) === before
        ? extra.meta
        : { ...extra.meta, unreadRows: plan.unreadRows };
    const tx: StoreCommit = { ...extra, ...(meta ? { meta } : {}) };
    if (plan.put.size > 0) tx.put = [...plan.put.values()];
    if (plan.outboxPut.size > 0) tx.outboxPut = [...plan.outboxPut.values()];
    if (plan.outboxDelete.size > 0) {
      tx.outboxDelete = [...plan.outboxDelete.values()];
    }
    if (plan.quarantinePut.size > 0) {
      tx.quarantinePut = [...plan.quarantinePut.values()];
    }
    if (plan.quarantineDelete.size > 0) {
      tx.quarantineDelete = [...plan.quarantineDelete.values()];
    }
    await this.adapter.commit(tx);

    this.journalSeq += plan.put.size;
    if (meta) this.storeMeta = { ...this.storeMeta, ...meta };
    for (const r of plan.records.values()) this.setRecord(r);
    for (const [h, row] of plan.outboxPut) this.outbox.set(h, row);
    for (const h of plan.outboxDelete.keys()) this.outbox.delete(h);
    for (const [h, row] of plan.quarantinePut) this.quarantine.set(h, row);
    for (const h of plan.quarantineDelete.keys()) this.quarantine.delete(h);
  }

  // --- records ---------------------------------------------------------------

  /** A command's write as a record, checked by its kind's schema; null when it fails. */
  private recordFor(
    w: RecordWrite,
    before: LocalRecord | null,
    now: IsoDateTime,
    hlc: Hlc,
  ): LocalRecord | null {
    const deletedAt =
      w.data === null ? (before?.deletedAt ?? now) : (w.deletedAt ?? null);
    // A tombstone keeps the record's last data (undo, restore) until the
    // wipe; a purge keeps none, as the wipe.
    let data: unknown =
      w.data === null && w.purge ? null : (w.data ?? before?.data ?? null);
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
      potOrder: potOrderOf(before),
      hlc: w.zeroClock ? hlcZero(this.ctx.deviceId) : hlc,
      deletedAt,
      data,
    });
    return parsed.ok ? parsed.record : null;
  }

  private async slotFor(kind: RecordKind, id: Id): Promise<Uint8Array> {
    const key = keyOf(kind, id);
    let slot = this.slots.get(key);
    if (!slot) {
      slot = await slotOf(this.provider, this.keys, kind, id);
      this.slots.set(key, slot);
    }
    return slot;
  }

  private seal(record: LocalRecord): Promise<SealedRow> {
    return this.sealRaw(record as unknown as RawRecord);
  }

  private async sealRaw(record: RawRecord): Promise<SealedRow> {
    const slot = await this.slotFor(record.kind as RecordKind, record.id);
    const blob = await sealRecord(
      this.provider,
      this.keys,
      { pocketId: this.ctx.pocketId, slot, hlc: record.hlc },
      record,
    );
    return { slot, epoch: this.keys.epoch, hlc: record.hlc, blob };
  }

  private recordOf(kind: RecordKind, id: Id): LocalRecord | null {
    return this.records.get(kind)?.get(id) ?? null;
  }

  private setRecord(r: LocalRecord): void {
    let byKind = this.records.get(r.kind);
    if (!byKind) {
      byKind = new Map();
      this.records.set(r.kind, byKind);
    }
    byKind.set(r.id, r);
    this.sorted.delete(r.kind);
  }

  private sortedOf(kind: RecordKind): LocalRecord[] {
    let rows = this.sorted.get(kind);
    if (!rows) {
      rows = [...(this.records.get(kind)?.values() ?? [])].sort(byId);
      this.sorted.set(kind, rows);
    }
    return rows;
  }

  private makeView(): LocalState {
    return {
      get: <K extends RecordKind>(kind: K, id: Id): DataOf<K> | null => {
        const r = this.recordOf(kind, id);
        return r && isLive(r) ? (r.data as DataOf<K>) : null;
      },
      all: <K extends RecordKind>(kind: K): DataOf<K>[] =>
        this.sortedOf(kind)
          .filter(isLive)
          .map((r) => r.data as DataOf<K>),
      record: <K extends RecordKind>(kind: K, id: Id): LocalRecord<K> | null =>
        (this.recordOf(kind, id) as LocalRecord<K> | null) ?? null,
      records: <K extends RecordKind>(kind: K): LocalRecord<K>[] =>
        [...this.sortedOf(kind)] as LocalRecord<K>[],
    };
  }

  // --- snapshot, queue, clock ------------------------------------------------

  private async snapshotNow(): Promise<void> {
    if (this.snapshotSeq >= 0 && this.journalSeq <= this.snapshotSeq) return;
    const records = RECORD_KINDS.flatMap((k) => this.sortedOf(k));
    const snapshot = await sealSnapshot(
      this.provider,
      this.keys,
      this.ctx.pocketId,
      this.journalSeq,
      records,
    );
    await this.adapter.writeSnapshot(snapshot);
    this.snapshotSeq = snapshot.journalSeq;
  }

  private scheduleSnapshot(): void {
    if (this.closed) return;
    this.clearIdle();
    this.idleTimer = timers.setTimeout(() => {
      this.idleTimer = null;
      if (this.closed) return;
      this.enqueue(() => this.snapshotNow()).catch(() => {
        // Written again at the next idle, background or pull.
      });
    }, SNAPSHOT_IDLE_MS);
  }

  private clearIdle(): void {
    if (this.idleTimer !== null) {
      timers.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    if (this.closed) return Promise.reject(new Error("store: closed"));
    const next = this.queue.then(task);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private emit(notes: readonly Note[], more = false, cause?: "clock"): void {
    for (const listener of this.listeners) {
      try {
        listener(notes, more, cause);
      } catch {
        // A screen's listener never breaks the store.
      }
    }
  }

  /**
   * A complete pull within `CAUGHT_UP_MS` (Cloud Sync on). A pull time ahead
   * of the corrected clock (stamped while the clock was wrong) never counts.
   */
  private caughtUp(): boolean {
    const at = this.storeMeta.lastPulledAt;
    if (at === null) return false;
    const age = this.wallNow() - Date.parse(at);
    return age >= 0 && age <= CAUGHT_UP_MS;
  }

  /** Now on the corrected clock, ms. */
  private wallNow(): number {
    const [wall, at] = [this.ctx.wallMs(), this.bootNow()];
    const local = this.correctedAt(wall, at);
    // A Date or a clock change may arrive while a command waits behind
    // storage. Sample again here, inside the serial queue, before dating
    // writes. The sync runner still persists offset and anchor corrections.
    const relay = this.ctx.relayNow?.() ?? null;
    return relay !== null &&
      Math.abs(local - relay) > MAX_CLOCK_AHEAD_MS &&
      this.sureOf(relay, wall, at)
      ? relay
      : local;
  }

  private bootNow(): BootClock | null {
    return this.ctx.bootClock?.() ?? null;
  }

  private correctedAt(wall: number, at: BootClock | null): number {
    return clockAt(this.storeMeta, wall, at);
  }

  private sinceAnchor(at: BootClock | null): number | null {
    return sinceAnchorOf(this.storeMeta.clockAnchor, at);
  }

  /** The anchor is under a minute old and the kept offset is still the clocks' own: not written again. */
  private anchorFresh(clockOffsetMs: number, at: BootClock): boolean {
    const since = this.sinceAnchor(at);
    return (
      since !== null &&
      since < ANCHOR_KEPT_MS &&
      Math.abs(clockOffsetMs - this.storeMeta.clockOffsetMs) <=
        CLOCK_TOLERANCE_MS
    );
  }
}
