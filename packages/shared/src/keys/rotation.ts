// A new key after a lost or stolen device (local-first design §6.6;
// docs/design/screens/devices.md § Key rotation). The device that revoked
// it, after its outbox is empty:
//
// 1. `begin`: `POST keys/rotate {begin, e+1}`, with the current key's proof
//    and the next key's verifier; the relay then takes both epochs;
// 2. `upload`: every record (tombstones included) sealed again under the
//    new key, in its new slot, with its own clock, pushed in batches; the
//    records a newer app wrote, kept aside here, too. The
//    store stays usable meanwhile and other devices still push under epoch
//    e: after each pass the device catches up (its own writes pushed, the
//    others' pulled) and seals again whatever changed, until a pass finds
//    nothing new. A record counts as sent once the relay holds a version of
//    it that opens under the new key: this one, or a newer one read back;
// 3. `envelope`: the `recovery` envelope of the new key, for the words this
//    device holds, or for new words when it holds none: those are kept by
//    the platform before their envelope goes up (they then wait on Home's
//    banner), so the server never holds an envelope no one can open;
// 4. `commit`, with the new key's proof: the relay deletes epoch e;
// 5. `switch`: what changed since the last pass goes up under the new key
//    (all of it after a resume), then the platform starts this device's
//    store again under the new key, filled from the old store's own records
//    (`StoreSeed`) in the step that removes the old one. If they can't be
//    carried over, the old store stays and the switch fails.
//
// Each step is saved before the next begins (`save`, with the new key: the
// platform keeps it as it keeps the data key), so a kill resumes where it
// stopped; a resumed upload seals everything again (the relay keeps the
// newest version per slot, the same one twice changes nothing). A begin or
// commit sent again with the same key changes nothing. Refused, the rotation
// reads `GET me` and shows its key: ended by the server, or begun before keys
// were proven, it begins again; overtaken by another key, its saved state
// goes (`RotationOvertakenError`) and the device pairs; when nothing proves
// either, the state is kept for later (`RotationUnsureError`).
// Other devices get the new key by pairing again, and then
// offer every record they hold under it (`offerRecords`): a write another
// device pushed under epoch e after this device's last pass comes back that
// way. The roster can't carry per-device wraps yet (the report's contract
// request).
//
// The words a device shows and wraps with are always words that open the
// Pocket's current envelope: a rotation wraps only with this device's words
// when they open it (else it makes new ones), and a device that moves to a
// new key checks its words against the new key's envelope
// (`forgetWordsThatDontOpen`).
import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import { BLOB_MAX_BYTES, type SealedRecordWire } from "../api/relay";
import { base64urlToBytes, bytesToBase64url } from "../crypto/bytes";
import { deriveKeys, openRecord, sealRecord, slotOf } from "../crypto/envelope";
import { newPhrase } from "../crypto/phrase";
import {
  CryptoError,
  type CryptoProvider,
  type PocketKeys,
} from "../crypto/types";
import type { Id } from "../domain/primitives";
import { compareHlc, hlcNow, hlcZero } from "../local/hlc";
import { compareAge, compareVersions, repaired } from "../local/merge";
import { type StoreSeed, sealSeed } from "../local/seed";
import type {
  CarriedRows,
  Hlc,
  LocalRecord,
  RawRecord,
  RecordKind,
} from "../local/types";
import { pushSealed } from "../local/upload";
import { keyVerifier } from "./envelope-tag";
import { envelopeForWords } from "./first-key";
import {
  forgetWordsThatDontOpen,
  type HeldKey,
  ownsEpoch,
  ownsKey,
  type RotationState,
  type RotationStep,
  restartRotation,
  rotationPocket,
  wordsOpenEnvelope,
} from "./rotation-state";
import { refuseOlderKey } from "./route";

export * from "./rotation-state";

/**
 * Another key passed this rotation, or this device's own key is no longer
 * the Pocket's: the saved state is gone, the store untouched, and the device
 * gets the current key by pairing or the 12 words.
 */
export class RotationOvertakenError extends Error {
  constructor() {
    super("rotation: the Pocket has another key");
    this.name = "RotationOvertakenError";
  }
}

/**
 * Nothing says yet whether this rotation still stands, or whose Pocket it is
 * (the Pocket's key isn't confirmed, the relay is at an epoch that doesn't
 * fit). KEEP the saved state as it is and try again later: it may hold the
 * only copy of the Pocket's key. Never delete it for this error.
 */
export class RotationUnsureError extends Error {
  constructor() {
    super("rotation: can't tell yet, kept for later");
    this.name = "RotationUnsureError";
  }
}

/** A saved rotation of another Pocket, by the id it names: never resumed here; the caller sets it aside (`savedRotationAction`). */
export class RotationOfAnotherPocketError extends Error {
  constructor() {
    super("rotation: another Pocket's");
    this.name = "RotationOfAnotherPocketError";
  }
}

/** `RotationDeps.active` said to stop (a sign-out): nothing more is saved or sent. */
export class RotationStoppedError extends Error {
  constructor() {
    super("rotation: stopped");
    this.name = "RotationStoppedError";
  }
}

export type RotationApi = Pick<
  ApiClient,
  | "keysRotate"
  | "syncPush"
  | "syncPull"
  | "keysEnvelopePut"
  | "keysEnvelopeGet"
  | "devicesKey"
> & {
  me(): Promise<{
    pocket: { keyEpoch: number; pendingKeyEpoch: number | null };
  }>;
};

/** The store a new key takes over, as the platform hands it. */
export type KeySwitchStore = {
  /**
   * Every record of the store, tombstones included, in a stable order, read
   * at the call (each pass reads again). Null when the store isn't open: the
   * upload refuses to go on (a commit would delete what it didn't seal);
   * at the switch it means nothing is left to send (the store already went).
   */
  records(): readonly LocalRecord[] | null;
  /** The same store's `LocalStore.carried`, or null when it isn't open. */
  carried(): Promise<CarriedRows | null>;
  /** This device, for the clock of a record sent again; else `carried`'s. */
  deviceId?: Id;
  /** The key this device keeps for the Pocket now, or null. */
  held(): Promise<HeldKey | null>;
  /**
   * The store starts again under the new key, holding `seed`: the old
   * store's rows go and the seed's (`seedCommit`) land in one transaction,
   * never an empty store in between. When that can't be done it throws with
   * the old store still open. `seed` is null only when the old store was
   * already gone (`records` null, a resume): with one still on the device,
   * it throws too. Called in the turn of the last read of `records`.
   */
  switchKey(
    key: { dataKey: Uint8Array; epoch: number },
    seed: StoreSeed | null,
  ): Promise<void>;
};

export type RotationDeps = KeySwitchStore & {
  provider: CryptoProvider;
  api: RotationApi;
  pocketId: Id;
  /**
   * This device's unsent changes pushed and the others' pulled, resolved
   * once done (the relay still takes epoch e until the commit). Throws when
   * it can't (offline): the rotation stops there and resumes later.
   */
  catchUp?(): Promise<void>;
  /** Saves the state before each step (null once done). */
  save(state: RotationState | null): Promise<void>;
  /** False once it must stop (a sign-out began): checked before each save and the switch. */
  active?(): boolean;
  /** The 12 words this device holds, or null. */
  words(): Promise<readonly string[] | null>;
  /** New words for the new key, kept where `words` reads them, before their envelope goes up. */
  keepWords(words: string[]): Promise<void>;
  /** 0 → 1 over the upload (_Nouvelle clé : ton budget est chiffré à nouveau… 42 %_). */
  onProgress?(fraction: number): void;
  /** The app's launch, when the caller names it (`RotationState.unread`). */
  launch?: string;
  /** Records per push (the relay takes 500 records or 1 MB). */
  batchSize?: number;
};

/** The relay's 1 MB, with room for the JSON around the rows. */
const PUSH_BYTES = 768 * 1024;
/** Upload passes before the commit; what still changes after goes up at the switch. */
const MAX_PASSES = 10;

const recordKey = (r: { kind: string; id: string }) => `${r.kind}:${r.id}`;
const asRaw = (r: LocalRecord) => r as unknown as RawRecord;

/** The relay doesn't take this key at this epoch. */
const refused = (error: unknown): error is ApiError =>
  error instanceof ApiError &&
  (error.code === "epoch_stale" || error.code === "key_refused");

export type OfferDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "syncPush">;
  pocketId: Id;
  batchSize?: number;
};

/** What `offerRecords` seals: a store's record, or one as its writer sealed it (`RawRecord`). */
export type OfferedRecord = { kind: string; id: Id; hlc: Hlc };
/** An offered record the relay holds a newer row for, and that row's clock. */
export type Superseded<R> = { record: R; slot: string; hlc: Hlc };

/**
 * Seals each record under `keys` (its slot, its own clock) and pushes them
 * in batches, with the key's proof. The relay keeps the newest version per
 * slot: the same one twice changes nothing, an older one comes back
 * superseded. Those are the answer: whether the row that won can be read is
 * the caller's to check. `onBatch` gets each push's records once the relay
 * answered it.
 */
export async function offerRecords<R extends OfferedRecord>(
  deps: OfferDeps,
  keys: PocketKeys,
  records: readonly R[],
  onBatch?: (offered: readonly R[]) => Promise<void> | void,
): Promise<Superseded<R>[]> {
  const size = deps.batchSize ?? 200;
  const superseded: Superseded<R>[] = [];
  let at = 0;
  while (at < records.length) {
    const batch: SealedRecordWire[] = [];
    const offered: R[] = [];
    let bytes = 0;
    while (at + batch.length < records.length && batch.length < size) {
      const record = records[at + batch.length] as R;
      const slot = await slotOf(
        deps.provider,
        keys,
        record.kind as RecordKind,
        record.id,
      );
      const blob = await sealRecord(
        deps.provider,
        keys,
        { pocketId: deps.pocketId, slot, hlc: record.hlc },
        record,
      );
      if (batch.length && blob.length > BLOB_MAX_BYTES) break;
      const wire = {
        slot: bytesToBase64url(slot),
        epoch: keys.epoch,
        hlc: record.hlc,
        blob: bytesToBase64url(blob),
      };
      const length = wire.blob.length + wire.hlc.length + 64;
      if (batch.length > 0 && bytes + length > PUSH_BYTES) break;
      batch.push(wire);
      offered.push(record);
      bytes += length;
      if (blob.length > BLOB_MAX_BYTES) break;
    }
    const answer = await pushSealed(deps.api, batch, keys.proof);
    for (const { slot, hlc } of answer.superseded) {
      const i = batch.findIndex((row) => row.slot === slot);
      if (i >= 0) superseded.push({ record: offered[i] as R, slot, hlc });
    }
    at += batch.length;
    await onBatch?.(offered);
  }
  return superseded;
}

type ReadBackDeps = OfferDeps & {
  api: Pick<ApiClient, "syncPush" | "syncPull">;
};

/** Every row of the relay, page after page, until `each` answers false. */
async function eachRow(
  api: Pick<ApiClient, "syncPull">,
  each: (row: SealedRecordWire) => Promise<boolean>,
): Promise<void> {
  let after = 0;
  for (;;) {
    const page = await api.syncPull({ query: { after } });
    for (const row of page.records) if (!(await each(row))) return;
    if (!page.more || page.seq <= after) return;
    after = page.seq;
  }
}

/** A relay row opened under `keys`, or null. */
async function openWire(
  deps: Pick<OfferDeps, "provider" | "pocketId">,
  keys: PocketKeys,
  row: SealedRecordWire,
): Promise<unknown> {
  if (row.epoch !== keys.epoch) return null;
  const slot = base64urlToBytes(row.slot);
  const ctx = { pocketId: deps.pocketId, slot, hlc: row.hlc };
  try {
    return await openRecord(
      deps.provider,
      keys,
      ctx,
      base64urlToBytes(row.blob),
    );
  } catch (error) {
    if (error instanceof CryptoError) return null;
    throw error;
  }
}

/** What stands over an offered record: a row that holds an earlier edit, or one that doesn't open. */
type Winner = Superseded<RawRecord> & { unread: boolean };

/**
 * One read of the relay: the offered records whose winning row can't stay,
 * with its clock; `reads`, whether this device opened another row meanwhile
 * (or, with no other there, one sealed here).
 */
async function wrongWinners(
  deps: ReadBackDeps,
  keys: PocketKeys,
  superseded: readonly Superseded<RawRecord>[],
): Promise<{ winners: Winner[]; reads: boolean }> {
  let opened = 0;
  let closed = 0;
  const waiting = new Map<string, Winner>(
    superseded.map((s) => [s.slot, { ...s, unread: true }]),
  );
  await eachRow(deps.api, async (row) => {
    const lost = waiting.get(row.slot);
    if (!lost) {
      if (opened === 0 && row.epoch === keys.epoch)
        (await openWire(deps, keys, row)) ? opened++ : closed++;
      return true;
    }
    const { record } = lost;
    const won = (await openWire(deps, keys, row)) as RawRecord | null;
    const same =
      won?.kind === record.kind && won.id === record.id && won.hlc === row.hlc;
    won ? opened++ : closed++;
    if (won && same && compareRaw(won, record) >= 0) waiting.delete(row.slot);
    else {
      const hlc = compareHlc(row.hlc, lost.hlc) > 0 ? row.hlc : lost.hlc;
      waiting.set(row.slot, { ...lost, hlc, unread: !same });
    }
    return waiting.size > 0;
  });
  const reads = opened > 0 || (closed === 1 && (await opensOwn(deps, keys)));
  return { winners: [...waiting.values()], reads };
}

/** A record sealed and opened here and now: this device's crypto works. */
async function opensOwn(
  deps: Pick<OfferDeps, "provider" | "pocketId">,
  keys: PocketKeys,
): Promise<boolean> {
  const hlc = hlcZero(deps.pocketId);
  const probe = { kind: "meta", id: deps.pocketId, hlc };
  const slot = await slotOf(deps.provider, keys, "meta", deps.pocketId);
  const ctx = { pocketId: deps.pocketId, slot, hlc };
  try {
    const blob = await sealRecord(deps.provider, keys, ctx, probe);
    const back = await openRecord(deps.provider, keys, ctx, blob);
    return JSON.stringify(back) === JSON.stringify(probe);
  } catch {
    return false;
  }
}

/** `compareVersions` reads only the fields every record has. */
const compareRaw = (a: RawRecord, b: RawRecord) =>
  compareVersions(a as unknown as LocalRecord, b as unknown as LocalRecord);

/** Reads of a row that keeps changing before giving up. */
const MAX_READS = 4;

/**
 * The offered records that didn't get through: a row that holds an earlier
 * edit won, or one that doesn't open, the same on two separate reads (one
 * failed open says nothing about the row).
 */
async function wonWrongly(
  deps: ReadBackDeps,
  keys: PocketKeys,
  superseded: readonly Superseded<RawRecord>[],
): Promise<{ winners: Winner[]; reads: boolean }> {
  let reads = true;
  const settled: Winner[] = [];
  let doubted = new Map<string, Hlc>();
  let left = superseded;
  for (let read = 0; left.length > 0; read++) {
    if (read === MAX_READS) throw unreadableCopy();
    const again: Winner[] = [];
    const seen = await wrongWinners(deps, keys, left);
    reads &&= seen.reads;
    for (const won of seen.winners) {
      const sure = !won.unread || doubted.get(won.slot) === won.hlc;
      (sure ? settled : again).push(won);
    }
    doubted = new Map(again.map((w) => [w.slot, w.hlc]));
    left = again;
  }
  return { winners: settled, reads };
}

const unreadableCopy = () =>
  new Error("rotation: the relay's copy can't be read");

/**
 * A row under the rotation's own key that this device reads around but can't
 * open or answer, the same as at an earlier launch: only another key goes
 * past it (`restartRotation`).
 */
class RotationBlockedError extends Error {
  constructor() {
    super("rotation: the relay's copy can't be read");
    this.name = "RotationBlockedError";
  }
}

/** This launch of the app: a row is answered only when an earlier one saw it. */
const LAUNCH = `${Date.now()}-${Math.random()}`;

/** The rows a rotation couldn't open, kept with its state between launches. */
type UnreadRows = {
  /** Of these rows, those an earlier launch noted at the same clock. */
  known(slot: string, hlc: Hlc): boolean;
  /** Keeps them for a later launch. */
  note(rows: readonly { slot: string; hlc: Hlc }[]): Promise<void>;
  /** The commit is done: the device goes on to the new key whatever the rows. */
  committed(): boolean;
};

/**
 * A store's records on their way to the relay under a new key, pass after
 * pass: what is sent, and the switch once all of it is.
 */
function newKeyUpload(
  deps: ReadBackDeps & KeySwitchStore,
  keys: PocketKeys,
  onBatch?: (offered: number, of: number) => Promise<void> | void,
  check?: () => void,
  unreadRows?: UnreadRows,
) {
  // Records of this store under a row that doesn't open: left to the new key's.
  const left = new Set<string>();
  // Record → the clock it was offered with, once the relay holds it readable.
  const sent = new Map<string, Hlc>();
  const asideSent = new Map<string, Hlc>();
  const closed = () => new Error("rotation: the store isn't open");

  /**
   * Offers `records`; each is on the relay, or a later edit that opens is,
   * when it resolves. Under a row that doesn't open, a record goes up again
   * only on the terms of `LocalStore`'s own repairs: the row was there at an
   * earlier launch, this device opened its own stored row and others of the
   * relay. Until then a rotation stops before its commit, saved. Past the
   * commit, and on a device that takes the new key, the record stays in the
   * new store (`left`), which answers the row by the same terms: nothing
   * keeps a device off the Pocket's key.
   */
  const offer = async (
    own: readonly RawRecord[],
    aside: readonly RawRecord[],
    carried: CarriedRows,
  ) => {
    const records = [...own, ...aside];
    // One kept aside goes on as such: no older version is left to send.
    const ownKeys = new Set(own.map(recordKey));
    for (const r of records) left.delete(recordKey(r));
    const stored = (r: RawRecord) =>
      carried.fromMemory?.includes(recordKey(r)) === false;
    const refusedOf = async (offered: readonly RawRecord[]) => {
      const { winners, reads } = await wonWrongly(
        deps,
        keys,
        await offerRecords(deps, keys, offered, (batch) =>
          offered === records
            ? onBatch?.(batch.length, records.length)
            : undefined,
        ),
      );
      const unread = winners.filter((w) => w.unread);
      if (!unreadRows || unreadRows.committed()) {
        for (const key of unread.map((w) => recordKey(w.record)))
          if (ownKeys.has(key)) left.add(key);
        return winners.filter((w) => !w.unread);
      }
      const seen = (w: Winner) => reads && unreadRows.known(w.slot, w.hlc);
      if (!unread.every((w) => seen(w) && stored(w.record))) {
        await unreadRows.note(unread);
        throw unread.some((w) => seen(w) && !stored(w.record))
          ? new RotationBlockedError()
          : unreadableCopy();
      }
      return winners;
    };
    const lost = await refusedOf(records);
    if (lost.length === 0) return;
    // The same edit again, just above the row's clock, with its own. The
    // clock names this device: no other gives the same one.
    const by = deps.deviceId ?? carried.meta.deviceId;
    const again = lost.map(({ record, hlc }) =>
      repaired(record, hlcNow(hlc, 0, by)),
    );
    if ((await refusedOf(again)).length > 0) throw unreadableCopy();
  };

  /** Sends what of `all` and of the rows kept aside isn't sent yet; how many. */
  const sendNew = async (all: readonly LocalRecord[], carried: CarriedRows) => {
    const raw = new Map(carried.records.map((r) => [recordKey(r), r]));
    const read = new Map(all.map((r) => [recordKey(r), r]));
    const aside = carried.aside
      .map(({ record }) => record)
      .filter((r) => {
        const own = read.get(recordKey(r));
        return own === undefined || compareAge(r, own) > 0;
      });
    const newer = new Set(aside.map(recordKey));
    const todo = all.filter((r) => sent.get(recordKey(r)) !== r.hlc);
    const asideTodo = aside.filter(
      (r) => asideSent.get(recordKey(r)) !== r.hlc,
    );
    const records = todo
      .filter((r) => !newer.has(recordKey(r)))
      .map((r) => {
        const sealed = raw.get(recordKey(r));
        return sealed?.hlc === r.hlc ? sealed : asRaw(r);
      });
    if (todo.length + asideTodo.length === 0) return 0;
    await offer(records, asideTodo, carried);
    for (const r of todo) sent.set(recordKey(r), r.hlc);
    for (const r of asideTodo) asideSent.set(recordKey(r), r.hlc);
    return todo.length + asideTodo.length;
  };

  const read = async () => {
    const all = deps.records();
    const carried = all === null ? null : await deps.carried();
    if (all === null || carried === null) throw closed();
    return { all, carried };
  };

  return {
    /** One pass over the open store; how many records it sent. */
    async pass(): Promise<number> {
      const { all, carried } = await read();
      return sendNew(all, carried);
    },
    /**
     * Sends what is left, seals the whole store for the new key, and hands
     * both over. Re-read after each asynchronous step: the platform's
     * guarded switch starts in the same turn as a read that finds the store
     * as it was sealed. A busy store keeps the saved step for a retry
     * instead of losing the last edit.
     */
    async finish(key: { dataKey: Uint8Array; epoch: number }): Promise<void> {
      if (deps.records() === null && sent.size === 0)
        return deps.switchKey(key, null);
      for (let pass = 0; pass <= MAX_PASSES; pass++) {
        const { all, carried } = await read();
        if ((await sendNew(all, carried)) > 0) continue;
        const seed = await sealSeed(
          deps.provider,
          keys,
          deps.pocketId,
          carried,
          // A rotation is the first to send each record under its key: what
          // is left was never sent. Else another device may have sent it.
          unreadRows
            ? left
            : new Set(carried.unsent?.filter((key) => left.has(key))),
        );
        const clocks = new Map(
          carried.records.map((r) => [recordKey(r), r.hlc]),
        );
        check?.();
        const now = deps.records();
        if (now === null) throw closed();
        if (
          now.length === clocks.size &&
          now.every((r) => clocks.get(recordKey(r)) === r.hlc)
        )
          return deps.switchKey(key, seed);
      }
      throw new Error("rotation: store still changing");
    },
  };
}

/**
 * A device whose key went stale (another device rotated it) got the new key
 * by pairing again: every record it holds goes up under the new key (its
 * unsent changes, and any it pushed under the old epoch after the rotating
 * device's last pass, which the commit deleted), then the platform starts
 * its store again under the new key with those records. Its words are checked
 * against the new key's envelope first (the switch may reload the page). A
 * key older than the one it holds is refused before anything is sent
 * (`OlderKeyError`).
 */
export async function moveToNewKey(
  deps: ReadBackDeps &
    KeySwitchStore & {
      api: Pick<ApiClient, "syncPush" | "syncPull" | "keysEnvelopeGet">;
    } & Pick<
      Parameters<typeof forgetWordsThatDontOpen>[0],
      "words" | "opened" | "forgetWords" | "doubtWords"
    >,
  key: { dataKey: Uint8Array; epoch: number },
): Promise<void> {
  refuseOlderKey(await deps.held(), key);
  const keys = await deriveKeys(deps.provider, key.dataKey, key.epoch);
  const upload = newKeyUpload(deps, keys);
  if (deps.records() !== null) await upload.pass();
  await forgetWordsThatDontOpen(deps);
  await upload.finish({ dataKey: key.dataKey, epoch: key.epoch });
}

/**
 * Runs the rotation from `state.step` to the end; resolves with the new words
 * when it made some. Throws `RotationOvertakenError` (saved state dropped),
 * `RotationOfAnotherPocketError`, `RotationUnsureError` (the caller keeps the
 * state and tries later: `savedRotationAction` says where) or `RotationStoppedError` (nothing changed),
 * or the failure of a step, which stays saved for a resume.
 */
export async function rotateKey(
  deps: RotationDeps,
  from: RotationState,
): Promise<{ newWords: string[] | null }> {
  const check = () => {
    if (deps.active?.() === false) throw new RotationStoppedError();
  };
  check();
  const whose = await rotationPocket(deps, from, await deps.held());
  if (whose === "other") throw new RotationOfAnotherPocketError();
  if (whose === "unsure") throw new RotationUnsureError();
  let state: RotationState = { ...from, pocketId: deps.pocketId };
  const save = async (next: RotationState) => {
    check();
    state = next;
    await deps.save(state);
  };
  const overtaken = async (): Promise<never> => {
    await deps.save(null);
    throw new RotationOvertakenError();
  };

  // Saved at the switch: what this device holds goes up under the new key, so
  // that key must still be the Pocket's. With no store left, the key is all
  // there is, and nothing goes up.
  let standing: Standing =
    state.step === "switch" &&
    deps.records() !== null &&
    (await ownsEpoch(deps.provider, deps.api, state)) !== true
      ? await standingOf(deps, state)
      : "ours";
  let newKey = false;
  for (let restarts = 0; ; restarts++) {
    if (standing === "overtaken") return overtaken();
    if (standing === "unsure") throw new RotationUnsureError();
    if (standing === "again")
      await save({ ...state, step: "begin", uploaded: 0 });
    try {
      await runSteps(deps, () => state, save, check, overtaken);
      await deps.save(null);
      return { newWords: state.newWords };
    } catch (error) {
      if (
        error instanceof RotationBlockedError &&
        state.step === "upload" &&
        !newKey
      ) {
        newKey = true;
        await save(restartRotation(deps.provider, state));
        continue;
      }
      // `key_unconfirmed` too: the state waits for the Pocket's key.
      if (!refused(error)) throw error;
      const beginning = state.step === "begin";
      // The Pocket's current key isn't this device's.
      if (beginning && error.code === "key_refused") return overtaken();
      standing = await standingOf(deps, state);
      const tried = beginning || restarts > 0;
      if (standing === "ours" || (standing === "again" && tried)) throw error;
    }
  }
}

/**
 * Where a rotation past its begin stands, by what the relay answers to its
 * key: `again`, the current key still stands and it begins again; `unsure`,
 * nothing proves anything and it is kept.
 */
type Standing = "ours" | "again" | "overtaken" | "unsure";
type StandingDeps = {
  provider: CryptoProvider;
  api: RotationApi;
  pocketId: Id;
};

async function standingOf(
  deps: StandingDeps,
  state: RotationState,
): Promise<Standing> {
  const { keyEpoch, pendingKeyEpoch } = (await deps.api.me()).pocket;
  const before = keyEpoch === state.epoch - 1;
  // The server ended it: sync went off and on.
  if (before && pendingKeyEpoch === null) return "again";
  if (keyEpoch < state.epoch && !(before && pendingKeyEpoch === state.epoch))
    return "unsure";
  const epoch = Math.max(keyEpoch, state.epoch);
  const ours = await ownsEpoch(deps.provider, deps.api, { ...state, epoch });
  if (ours === null) return "unsure";
  if (ours) return "ours";
  if (!before) return "overtaken";
  return (await beganUnproven(deps, state)) ? "again" : "overtaken";
}

/**
 * Whether the pending rotation that refuses this one's key may be this very
 * one, begun before a begin named its key (the relay refuses every key for
 * it). Its rows tell: one that opens under this key, or none when this one
 * sent none. A rotation begun over this one deleted its rows.
 */
async function beganUnproven(
  deps: StandingDeps,
  state: RotationState,
): Promise<boolean> {
  const keys = await deriveKeys(deps.provider, state.dataKey, state.epoch);
  let rows = 0;
  let opened = false;
  await eachRow(deps.api, async (row) => {
    if (row.epoch !== state.epoch) return true;
    rows++;
    opened = (await openWire(deps, keys, row)) !== null;
    return !opened;
  });
  return opened || (rows === 0 && state.uploaded === 0);
}

async function runSteps(
  deps: RotationDeps,
  now: () => RotationState,
  save: (state: RotationState) => Promise<void>,
  check: () => void,
  overtaken: () => Promise<never>,
): Promise<void> {
  const advance = (step: RotationStep, extra = {}) =>
    save({ ...now(), step, ...extra });
  await save(now());
  const { dataKey, epoch } = now();
  const keys = await deriveKeys(deps.provider, dataKey, epoch);
  let done = 0;
  const onBatch = async (offered: number, of: number) => {
    done += offered;
    await advance(now().step, { uploaded: now().uploaded + offered });
    deps.onProgress?.(done / Math.max(done, of));
  };
  const launch = deps.launch ?? LAUNCH;
  const upload = newKeyUpload(deps, keys, onBatch, check, {
    known: (slot, hlc) => {
      const seen = now().unread?.[slot];
      return seen?.hlc === hlc && seen.launch !== launch;
    },
    note: async (rows) => {
      const unread = { ...now().unread };
      for (const { slot, hlc } of rows)
        if (unread[slot]?.hlc !== hlc) unread[slot] = { hlc, launch };
      await advance(now().step, { unread });
    },
    committed: () => now().step === "switch",
  });

  if (now().step === "begin") {
    const held = await deps.held();
    if (held === null) throw new Error("rotation: no key on this device");
    // Begun with an older key, the commit would delete rows it can't read.
    if (held.epoch !== epoch - 1) {
      const passed =
        held.epoch >= epoch
          ? held.proof !== keys.proof
          : (await ownsKey(deps.api, { ...held, epoch: epoch - 1 })) === false;
      if (passed) return overtaken();
      throw new RotationUnsureError();
    }
    await deps.api.keysRotate({
      body: {
        phase: "begin",
        epoch,
        proof: held.proof,
        next: keyVerifier(keys.proof),
      },
    });
    await advance("upload", { uploaded: 0 });
  }

  if (now().step === "upload") {
    deps.onProgress?.(0);
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      await deps.catchUp?.();
      check();
      if ((await upload.pass()) === 0) break;
    }
    deps.onProgress?.(1);
    await advance("envelope");
  }

  if (now().step === "envelope") {
    // This rotation's own new words, else this device's when they open the
    // current envelope (words left from before another device's rotation
    // don't: wrapping with them would lock out the words the person noted).
    let words = now().newWords;
    if (words === null) {
      const held = await deps.words();
      if (
        held !== null &&
        (await wordsOpenEnvelope(deps.provider, deps.api, held))
      ) {
        words = [...held];
      }
    }
    if (words === null) {
      const made = newPhrase(deps.provider);
      words = made;
      // Kept before their envelope goes up: if the upload or anything after
      // fails, the same words are read back and used again.
      await advance("envelope", { newWords: made });
      await deps.keepWords(made);
    } else if (now().newWords !== null) {
      // Resumed: kept again in case the first keep didn't land.
      check();
      await deps.keepWords(words);
    }
    const blob = await envelopeForWords(deps.provider, words, dataKey, epoch);
    await deps.api.keysEnvelopePut({
      body: {
        kind: "recovery",
        epoch,
        blob: bytesToBase64url(blob),
        proof: keys.proof,
      },
    });
    await advance("commit");
  }

  if (now().step === "commit") {
    await deps.api.keysRotate({
      body: { phase: "commit", epoch, proof: keys.proof },
    });
    await advance("switch");
  }

  // What changed since the last pass (or everything, resumed) goes up under
  // the new key before the store starts again under it.
  check();
  await upload.finish({ dataKey, epoch });
}
