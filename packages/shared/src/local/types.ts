// The local record store's contracts (local-first plan, Task K1; design §5.2,
// §7). Orchestrator-owned: a lane that needs a change asks.
//
// A record is a domain row wrapped with its kind, schema version, clock and
// tombstone. Every device keeps every record of its Pocket, sealed at rest;
// the store decrypts them once at open and keeps them in memory. Each record
// kind's data schema is in `records.ts`.
import type { Timestamp } from "../domain/common";
import type { Id, IsoDate } from "../domain/primitives";
import type { DataOf } from "./records";

/** An ISO 8601 timestamp with a zone (`2026-12-08T20:14:00.000Z`), as the domain's `Timestamp`. */
export type IsoDateTime = Timestamp;

/**
 * A hybrid logical clock (design §7.1): `${millis}-${counter}-${deviceId}`,
 * the wall-clock milliseconds on 13 digits, a counter on 4 lowercase hex
 * digits (0000–ffff), then the device's id. Fixed widths, so two clocks
 * compare as strings; equal millis and counters go to the higher device id.
 * `hlcZero(deviceId)` (`0000000000000-0000-<deviceId>`) sorts below every
 * real clock: a materialized automatic entry is written with it, so any real
 * edit or delete beats it (design §5.3).
 */
export type Hlc = string;

/**
 * Every record kind (design §5.2; plan, Checked at kick-off point 3): one per
 * domain table, except `transaction_tags` (folded into `transaction.tags`)
 * and `sync_ops` (server only), plus the device roster and the Pocket's meta.
 */
export const RECORD_KINDS = [
  "settings",
  "monthStartRule",
  "account",
  "pot",
  "group",
  "line",
  "lineOverride",
  "transaction",
  "tag",
  "pendingTransfer",
  "carriedEntry",
  "monthClose",
  "closedMonthEdit",
  "checkIn",
  "device",
  "meta",
  "firstMonth",
  "unplannedKept",
] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

/**
 * One record (design §5.2), distributive over its kind: `LocalRecord` alone
 * is the union of every kind's record, narrowed by `kind`.
 *
 * - `id`: the row's id (`data.id` is the same), a UUID v7 or, for a natural
 *   key, `idFor(kind, key)` (`local/ids.ts`, the only place such ids are made).
 * - `v`: the record schema version it was written at (`RECORD_VERSION`). A
 *   record with a newer `v` than this app knows goes to quarantine.
 * - `deletedAt`: set on a tombstone. A tombstone keeps its id, clock and
 *   `deletedAt` forever, and its last `data` until it is 30 days old; then
 *   `data` is null (`wipeTombstoneData`). A soft-deleted transaction or
 *   pending transfer is a tombstone that still has its data (undo, restore,
 *   the engine's "deleted automatic entry" rule); its row's own `deletedAt`
 *   equals the record's.
 * - `data`: the domain row, parsed by `recordSchemas[kind]` on write and on
 *   read; null only on a tombstone older than 30 days.
 */
export type LocalRecord<K extends RecordKind = RecordKind> =
  K extends RecordKind
    ? {
        kind: K;
        id: Id;
        v: number;
        hlc: Hlc;
        /**
         * The clock of the edit it holds, when `hlc` isn't it: the record was
         * sent again above a row that couldn't stand (`repaired` in
         * `merge.ts`). Absent on an edit, whose own clock says when it was
         * made. An older app ignores it.
         */
        origin?: Hlc;
        /** First posting order of an edited pot movement. Legacy records derive it. */
        potOrder?: string;
        deletedAt: IsoDateTime | null;
        data: DataOf<K> | null;
      }
    : never;

/**
 * The decrypted state commands and views read (design §5.3). Reads never
 * fail on a dangling reference: a row pointing at an unknown or deleted
 * record reads that reference as missing (tolerant reads, design §7.3).
 */
export interface LocalState {
  /** A live record's data (not a tombstone), or null. */
  get<K extends RecordKind>(kind: K, id: Id): DataOf<K> | null;
  /** Every live record's data of a kind, sorted by id (the same order on every device). */
  all<K extends RecordKind>(kind: K): DataOf<K>[];
  /** A record, tombstones included, or null when this device has never seen it. */
  record<K extends RecordKind>(kind: K, id: Id): LocalRecord<K> | null;
  /** Every record of a kind, tombstones included, sorted by id. */
  records<K extends RecordKind>(kind: K): LocalRecord<K>[];
}

/** A record sealed for storage and the relay (design §5.4, §6.1). */
export type SealedRow = {
  /** `HMAC-SHA-256(slotKey, kind ‖ ":" ‖ id)`, first 16 bytes: the record's place, kind and id hidden. */
  slot: Uint8Array;
  /** The data key's epoch it is sealed under. */
  epoch: number;
  /** The record's clock, in clear (the relay keeps the newest per slot). */
  hlc: Hlc;
  /** `nonce (12) ‖ AES-256-GCM(recordKey, pad(JSON(record)), aad)`, tag last. */
  blob: Uint8Array;
};

/** Why a row sits in quarantine; it stays there, counted, until an app update can read it. */
export type QuarantineReason =
  /** The blob fails to open (tampered, or sealed under a key this device lacks). */
  | "decrypt"
  /** The record fails its kind's schema. */
  | "schema"
  /** A kind or a `v` newer than this app knows. */
  | "version";

export type QuarantinedRow = SealedRow & { reason: QuarantineReason };

/**
 * The whole live state sealed as one blob by the record key (spike 2):
 * cold start opens it, then replays only the journal rows after
 * `journalSeq`. AAD `pocket/snapshot/v1|pocketId|epoch|journalSeq|recordVersions`
 * (`crypto/vectors.ts`). Not padded, not zod-parsed on open: this device
 * wrote it after validating every record in it, and its tag authenticates it.
 */
export type SealedSnapshot = {
  /** The highest journal seq it includes. */
  journalSeq: number;
  epoch: number;
  /** `recordVersionsKey()` when it was written; another value means rebuild from the journal. */
  recordVersions: string;
  blob: Uint8Array;
};

/** The relay's time `serverMs` when boot `boot`'s clock read `elapsedMs` (`StoreContext.bootClock`). */
export type ClockAnchor = {
  serverMs: number;
  elapsedMs: number;
  boot: number;
};

/** A clock the store can count on from the device's own: an offset, and an anchor where there is one. */
export type HeldClock = {
  clockOffsetMs: number;
  clockAnchor?: ClockAnchor | null;
};

/** What the store keeps besides rows, written in the same transaction as them. */
export type StoreMeta = {
  /** Paired with the cursor, never exported or shared between devices. */
  pullReceipt?: string;
  pocketId: Id;
  deviceId: Id;
  /** The key epoch this device seals under. */
  epoch: number;
  /** The highest clock this device has issued or received (`hlcNow`'s `last`). */
  lastHlc: Hlc;
  /**
   * Server time − device time in ms, from the relay's `Date` header (design
   * §7.1). On disk, as last measured or as the phone last went to the
   * background; read from `LocalStore.meta`, as of now
   * (the anchor below counted in): the device clock plus it is the corrected
   * clock.
   */
  clockOffsetMs: number;
  /**
   * The relay's time tied to the device's since-boot clock, where there is
   * one (the phone): it holds the corrected clock offline whatever the wall
   * clock says, until the device restarts (Phase 7, ledger G-5). Of this
   * device alone: never sealed, sent or exported. Absent on the web, before
   * the first relay date and in a store written before it.
   */
  clockAnchor?: ClockAnchor | null;
  /**
   * The clock as it was last sure, when the corrected clock has moved a
   * little from it since: how far a relay date may take it is counted from
   * here, never from the last date. Null or absent: the corrected clock
   * itself.
   */
  clockBase?: HeldClock | null;
  /**
   * A relay date too far from what this device knows (`LocalStore`'s
   * `doubtedDate`): kept for the person to confirm, used for nothing.
   */
  clockDoubt?: HeldClock | null;
  /**
   * Relay rows this key couldn't open where a readable version is held, by
   * slot (hex): the row's clock, and the cursor to pull from to read it
   * again. A row in it at the open was first seen in an earlier session
   * (`LocalStore.pullFrom`).
   */
  unreadRows?: Record<string, { hlc: Hlc; from: number }>;
  /** The last complete pull: the close's "caught up" check (design §7.5). */
  lastPulledAt: IsoDateTime | null;
  /**
   * A complete pull happened once on this copy (`LocalStore.firstPullDone`).
   * Unlike `lastPulledAt`, a clock correction keeps it. Absent in a store
   * written before it: `lastPulledAt` then says it.
   */
  pulledOnce?: boolean;
  /** A relay page has landed but more records are still outstanding. */
  pullIncomplete?: boolean;
  /** The last day `wipeTombstoneData` ran. */
  tombstonesWipedOn: IsoDate | null;
  /**
   * This device's versions the relay took, by slot (hex): the relay `seq`
   * its push was answered with (the Pocket's, so at least the row's own)
   * and when, at the store's corrected clock. Kept 30 days. Turning sync
   * off from a device that isn't the home keeps the ones pushed past the
   * home's pull position (`LocalStore.keepOwnUnsent`). Absent in a store
   * written before it.
   */
  pushed?: Record<string, [seq: number, ackedAtMs: number]>;
  /**
   * The client ids of the last plan moves this device ran, the newest last
   * (`MOVES_KEPT` at most): `LocalStore.run` moves nothing for one of them
   * (Phase 7, ledger R2). Written with the move's rows, so whoever opens the
   * store next knows them. The ids alone, the meta not being sealed: no line,
   * no amount. Of this device alone: never sealed, sent or exported. Absent
   * before the first move and in a store written before it.
   */
  movesDone?: Id[];
};

/** What `PersistenceAdapter.open` returns. */
export type StoredState = {
  snapshot: SealedSnapshot | null;
  /** Journal rows with a seq above `snapshot.journalSeq` (every row when there is no snapshot). */
  rows: SealedRow[];
  /** The highest journal seq written. */
  journalSeq: number;
  /** Record versions not yet acknowledged by the relay, one per slot. */
  outbox: SealedRow[];
  quarantine: QuarantinedRow[];
  /** The relay's `seq` pulled up to. */
  cursor: number;
  /** Null on a store never written. */
  meta: StoreMeta | null;
};

/** One atomic write: everything in it lands, or nothing does. */
export type StoreCommit = {
  /**
   * Journal rows. The journal keeps one row per slot: a put replaces the
   * slot's row and gives it the next seq (`journalSeq + 1`, `+ 2`… in array
   * order), so the rows after a seq are the records changed since.
   */
  put?: SealedRow[];
  /** Outbox rows, one per slot: a put replaces the slot's unsent row (coalescing). */
  outboxPut?: SealedRow[];
  /** Slots acknowledged by the relay. */
  outboxDelete?: Uint8Array[];
  quarantinePut?: QuarantinedRow[];
  /** Slots read again after an update. */
  quarantineDelete?: Uint8Array[];
  cursor?: number;
  meta?: Partial<StoreMeta>;
};

/**
 * The platform's storage (expo-sqlite on Android, IndexedDB on the web). It
 * only loads and writes sealed rows; it never sees plaintext.
 */
export interface PersistenceAdapter {
  open(): Promise<StoredState>;
  /** Journal rows with a seq above `afterSeq` (0: the whole journal, the snapshot's fallback). */
  readJournal(afterSeq: number): Promise<SealedRow[]>;
  writeSnapshot(snapshot: SealedSnapshot): Promise<void>;
  commit(tx: StoreCommit): Promise<void>;
  /** Deletes everything: only after an explicit, typed confirmation (`SUPPRIMER`, `RECOMMENCER`). */
  wipe(): Promise<void>;
}

/** A record as its writer sealed it: fields this version doesn't know are still in it. */
export type RawRecord = { kind: string; id: Id; hlc: Hlc } & Record<
  string,
  unknown
>;

/** Rows set aside unread, of one kind and for one reason; `kind` null when nothing here opens them. */
export type AsideCount = {
  kind: string | null;
  reason: QuarantineReason;
  count: number;
};

/** All a store holds, for a new key (`LocalStore.carried`, `sealSeed`). */
export type CarriedRows = {
  /** Every record, tombstones included. */
  records: RawRecord[];
  /** Records kept aside that this key opens and this version can't read. */
  aside: { record: RawRecord; reason: QuarantineReason }[];
  /**
   * Rows kept aside that no key here opens, as they are. None of a later
   * epoch: the relay has those, and the new key's store pulls them.
   */
  unread: QuarantinedRow[];
  /** The records still in the outbox, as `kind:id`: edits the relay never took. */
  unsent?: string[];
  /** The records whose own stored row didn't open just now, as `kind:id`: read from memory. Absent when that isn't known. */
  fromMemory?: string[];
  meta: StoreMeta;
};
