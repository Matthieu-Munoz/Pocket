// A new key after a lost or stolen device (local-first design §6.6;
// docs/design/screens/devices.md § Key rotation). The device that revoked
// it, after its outbox is empty:
//
// 1. `begin`: `POST keys/rotate {begin, e+1}`; the relay then takes both epochs;
// 2. `upload`: every record (tombstones included) sealed again under the
//    new key, in its new slot, with its own clock, pushed in batches. The
//    store stays usable meanwhile and other devices still push under epoch
//    e: after each pass the device catches up (its own writes pushed, the
//    others' pulled) and seals again whatever changed, until a pass finds
//    nothing new;
// 3. `envelope`: the `recovery` envelope of the new key, for the words this
//    device holds, or for new words when it holds none: those are kept by
//    the platform before their envelope goes up (they then wait on Home's
//    banner), so the server never holds an envelope no one can open;
// 4. `commit`: the relay deletes epoch e;
// 5. `switch`: what changed since the last pass goes up under the new key
//    (all of it after a resume), then the platform starts this device's
//    store again under the new key (it pulls the re-sealed records back).
//
// Each step is saved before the next begins (`save`, with the new key: the
// platform keeps it as it keeps the data key), so a kill resumes where it
// stopped; a resumed upload seals everything again (the relay keeps the
// newest version per slot, the same one twice changes nothing). A begin or
// commit that reached the server before the kill is recognised from `GET
// me`'s epochs. Other devices get the new key by pairing again, and then
// offer every record they hold under it (`offerRecords`): a write another
// device pushed under epoch e after this device's last pass comes back that
// way. The roster can't carry per-device wraps yet (the report's contract
// request).
//
// The words a device shows and wraps with are always words that open the
// Pocket's current envelope: a rotation wraps only with this device's words
// when they open it (else it makes new ones), and a device that moves to a
// new key forgets words that don't open the new key's envelope (another
// device's rotation made new ones), so _Mots de récupération_ never shows
// them as checked.
import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import { BLOB_MAX_BYTES, type SealedRecordWire } from "../api/relay";
import { bytesToBase64url } from "../crypto/bytes";
import { deriveKeys, sealRecord, slotOf } from "../crypto/envelope";
import { newPhrase } from "../crypto/phrase";
import type { CryptoProvider, PocketKeys } from "../crypto/types";
import type { Id } from "../domain/primitives";
import type { Hlc, LocalRecord } from "../local/types";
import { pushSealed } from "../local/upload";
import { envelopeForWords } from "./first-key";
import {
  forgetWordsThatDontOpen,
  type RotationState,
  type RotationStep,
  wordsOpenEnvelope,
} from "./rotation-state";

export * from "./rotation-state";
export type RotationApi = Pick<
  ApiClient,
  "keysRotate" | "syncPush" | "keysEnvelopePut" | "keysEnvelopeGet"
> & {
  me(): Promise<{
    pocket: { keyEpoch: number; pendingKeyEpoch: number | null };
  }>;
};

export type RotationDeps = {
  provider: CryptoProvider;
  api: RotationApi;
  pocketId: Id;
  /**
   * Every record of the store, tombstones included, in a stable order, read
   * at the call (each pass reads again). Null when the store isn't open: the
   * upload refuses to go on (a commit would delete what it didn't seal);
   * at the switch it means nothing is left to send (the store already went).
   */
  records(): readonly LocalRecord[] | null;
  /**
   * This device's unsent changes pushed and the others' pulled, resolved
   * once done (the relay still takes epoch e until the commit). Throws when
   * it can't (offline): the rotation stops there and resumes later.
   */
  catchUp?(): Promise<void>;
  /** Saves the state before each step (null once done). */
  save(state: RotationState | null): Promise<void>;
  /** The 12 words this device holds, or null. */
  words(): Promise<readonly string[] | null>;
  /** New words for the new key, kept where `words` reads them, before their envelope goes up. */
  keepWords(words: string[]): Promise<void>;
  /** The store starts again under the new key. */
  switchKey(key: { dataKey: Uint8Array; epoch: number }): Promise<void>;
  /** 0 → 1 over the upload (_Nouvelle clé : ton budget est chiffré à nouveau… 42 %_). */
  onProgress?(fraction: number): void;
  /** Records per push (the relay takes 500 records or 1 MB). */
  batchSize?: number;
};

/** The relay's 1 MB, with room for the JSON around the rows. */
const PUSH_BYTES = 768 * 1024;
/** Upload passes before the commit; what still changes after goes up at the switch. */
const MAX_PASSES = 10;

const recordKey = (r: LocalRecord) => `${r.kind}:${r.id}`;

const stale = (error: unknown) =>
  error instanceof ApiError && error.code === "epoch_stale";

export type OfferDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "syncPush">;
  pocketId: Id;
  batchSize?: number;
};

/**
 * Seals each record under `keys` (its slot, its own clock) and pushes them
 * in batches. The relay keeps the newest version per slot: an older one
 * comes back superseded, the same one twice changes nothing, so offering
 * everything a device holds loses nothing and overwrites nothing newer.
 * `onBatch` gets the records of each push once the relay took it.
 */
export async function offerRecords(
  deps: OfferDeps,
  keys: PocketKeys,
  records: readonly LocalRecord[],
  onBatch?: (sent: readonly LocalRecord[]) => Promise<void> | void,
): Promise<void> {
  const size = deps.batchSize ?? 200;
  let at = 0;
  while (at < records.length) {
    const batch: SealedRecordWire[] = [];
    const sent: LocalRecord[] = [];
    let bytes = 0;
    while (at + batch.length < records.length && batch.length < size) {
      const record = records[at + batch.length] as LocalRecord;
      const slot = await slotOf(deps.provider, keys, record.kind, record.id);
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
      sent.push(record);
      bytes += length;
      if (blob.length > BLOB_MAX_BYTES) break;
    }
    await pushSealed(deps.api, batch);
    at += batch.length;
    await onBatch?.(sent);
  }
}

/**
 * A device whose key went stale (another device rotated it) got the new key
 * by pairing again: every record it holds goes up under the new key (its
 * unsent changes, and any it pushed under the old epoch after the rotating
 * device's last pass, which the commit deleted), then the platform starts
 * its store again under the new key. Words it holds that don't open the new
 * key's envelope are forgotten first (the switch may reload the page).
 */
export async function moveToNewKey(
  deps: OfferDeps & {
    api: Pick<ApiClient, "syncPush" | "keysEnvelopeGet">;
    records(): readonly LocalRecord[] | null;
    /** The 12 words this device holds, or null. */
    words(): Promise<readonly string[] | null>;
    /** Removes them (they open no envelope of this Pocket any more). */
    forgetWords(): Promise<void>;
    switchKey(key: { dataKey: Uint8Array; epoch: number }): Promise<void>;
  },
  key: { dataKey: Uint8Array; epoch: number },
): Promise<void> {
  const keys = await deriveKeys(deps.provider, key.dataKey, key.epoch);
  const sent = new Map<string, Hlc>();
  const offer = (rows: readonly LocalRecord[]) =>
    offerRecords(deps, keys, rows, async (batch) => {
      for (const r of batch) sent.set(recordKey(r), r.hlc);
    });
  await offer(deps.records() ?? []);
  await forgetWordsThatDontOpen(deps);
  await finishUploads(deps.records, sent, offer, () => deps.switchKey(key));
}

/** Re-read after each asynchronous upload. Only start the platform's
 * guarded switch in the same turn as a stable read. A busy store keeps
 * the saved switch step for retry instead of losing the last edit. */
async function finishUploads(
  read: RotationDeps["records"],
  sent: Map<string, Hlc>,
  offer: (rows: readonly LocalRecord[]) => Promise<void>,
  switchKey: () => Promise<void>,
) {
  for (let pass = 0; pass <= MAX_PASSES; pass++) {
    const all = read();
    if (all === null && sent.size)
      throw new Error("rotation: the store isn't open");
    const todo = (all ?? []).filter((r) => sent.get(recordKey(r)) !== r.hlc);
    if (!todo.length) return switchKey();
    if (pass === MAX_PASSES) throw new Error("rotation: store still changing");
    await offer(todo);
  }
}

/** Runs the rotation from `state.step` to the end; resolves with the new words when it made some. */
export async function rotateKey(
  deps: RotationDeps,
  from: RotationState,
): Promise<{ newWords: string[] | null }> {
  let state = { ...from };
  const advance = async (step: RotationStep, extra = {}) => {
    state = { ...state, step, ...extra };
    await deps.save(state);
  };
  await deps.save(state);
  // What this run pushed under the new key: record → its clock then.
  const sent = new Map<string, Hlc>();
  const changed = (all: readonly LocalRecord[]) =>
    all.filter((r) => sent.get(recordKey(r)) !== r.hlc);
  const push = async (keys: PocketKeys, todo: readonly LocalRecord[]) => {
    const base = sent.size;
    let done = 0;
    await offerRecords(deps, keys, todo, async (batch) => {
      for (const r of batch) sent.set(recordKey(r), r.hlc);
      done += batch.length;
      await advance(state.step, { uploaded: state.uploaded + batch.length });
      deps.onProgress?.((base + done) / (base + todo.length));
    });
  };

  if (state.step === "begin") {
    try {
      await deps.api.keysRotate({
        body: { phase: "begin", epoch: state.epoch },
      });
    } catch (error) {
      const me = stale(error) ? await deps.api.me() : null;
      if (me?.pocket.pendingKeyEpoch !== state.epoch) throw error;
    }
    await advance("upload", { uploaded: 0 });
  }

  if (state.step === "upload") {
    const keys = await deriveKeys(deps.provider, state.dataKey, state.epoch);
    deps.onProgress?.(0);
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      await deps.catchUp?.();
      const all = deps.records();
      if (all === null) throw new Error("rotation: the store isn't open");
      const todo = changed(all);
      if (todo.length === 0) break;
      await push(keys, todo);
    }
    deps.onProgress?.(1);
    await advance("envelope");
  }

  if (state.step === "envelope") {
    // This rotation's own new words, else this device's when they open the
    // current envelope (words left from before another device's rotation
    // don't: wrapping with them would lock out the words the person noted).
    let words = state.newWords;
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
    } else if (state.newWords !== null) {
      // Resumed: kept again in case the first keep didn't land.
      await deps.keepWords(state.newWords);
    }
    const blob = await envelopeForWords(
      deps.provider,
      words,
      state.dataKey,
      state.epoch,
    );
    await deps.api.keysEnvelopePut({
      body: {
        kind: "recovery",
        epoch: state.epoch,
        blob: bytesToBase64url(blob),
      },
    });
    await advance("commit");
  }

  if (state.step === "commit") {
    try {
      await deps.api.keysRotate({
        body: { phase: "commit", epoch: state.epoch },
      });
    } catch (error) {
      const me = stale(error) ? await deps.api.me() : null;
      if (me?.pocket.keyEpoch !== state.epoch) throw error;
    }
    await advance("switch");
  }

  // What changed since the last pass (or everything, resumed) goes up under
  // the new key before the store starts again under it.
  const keys = await deriveKeys(deps.provider, state.dataKey, state.epoch);
  await finishUploads(
    deps.records,
    sent,
    (rows) => push(keys, rows),
    () => deps.switchKey({ dataKey: state.dataKey, epoch: state.epoch }),
  );
  await deps.save(null);
  return { newWords: state.newWords };
}
