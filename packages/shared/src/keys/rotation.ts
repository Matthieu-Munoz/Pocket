// A new key after a lost or stolen device (local-first design §6.6;
// docs/design/screens/devices.md § Key rotation). The device that revoked
// it, after its outbox is empty:
//
// 1. `begin`: `POST keys/rotate {begin, e+1}`; the relay then takes both epochs;
// 2. `upload`: every record (tombstones included) sealed again under the
//    new key, in its new slot, with its own clock, pushed in batches;
// 3. `envelope`: the `recovery` envelope of the new key, for the words this
//    device holds, or for new words when it holds none (they're then shown
//    and wait on Home's banner);
// 4. `commit`: the relay deletes epoch e;
// 5. `switch`: the platform starts this device's store again under the new
//    key (it pulls the re-sealed records back).
//
// Each step is saved before the next begins (`save`, with the new key: the
// platform keeps it as it keeps the data key), so a kill resumes where it
// stopped. A begin or commit that reached the server before the kill is
// recognised from `GET me`'s epochs. Other devices get the new key by
// pairing again: the roster can't carry per-device wraps yet (the report's
// contract request).
import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import type { SealedRecordWire } from "../api/relay";
import { bytesToBase64url } from "../crypto/bytes";
import { deriveKeys, sealRecord, slotOf } from "../crypto/envelope";
import type { CryptoProvider } from "../crypto/types";
import type { Id } from "../domain/primitives";
import type { LocalRecord } from "../local/types";
import { envelopeForWords, newDataKey, newRecoveryWords } from "./first-key";

export const ROTATION_STEPS = [
  "begin",
  "upload",
  "envelope",
  "commit",
  "switch",
] as const;
export type RotationStep = (typeof ROTATION_STEPS)[number];

export type RotationState = {
  /** The new epoch (the current one + 1). */
  epoch: number;
  /** The new data key (32 bytes): kept by the platform like the data key. */
  dataKey: Uint8Array;
  step: RotationStep;
  /** Records already pushed under the new key. */
  uploaded: number;
  /** New words made at the envelope step, until the platform shows them. */
  newWords: string[] | null;
};

export type RotationApi = Pick<
  ApiClient,
  "keysRotate" | "syncPush" | "keysEnvelopePut"
> & {
  me(): Promise<{
    pocket: { keyEpoch: number; pendingKeyEpoch: number | null };
  }>;
};

export type RotationDeps = {
  provider: CryptoProvider;
  api: RotationApi;
  pocketId: Id;
  /** Every record of the store, tombstones included, in a stable order. */
  records(): readonly LocalRecord[];
  /** Saves the state before each step (null once done). */
  save(state: RotationState | null): Promise<void>;
  /** The 12 words this device holds, or null. */
  words(): Promise<readonly string[] | null>;
  /** The store starts again under the new key. */
  switchKey(key: { dataKey: Uint8Array; epoch: number }): Promise<void>;
  /** 0 → 1 over the upload (_Nouvelle clé : rechiffrement de ton budget… 42 %_). */
  onProgress?(fraction: number): void;
  /** Records per push (the relay takes 500 records or 1 MB). */
  batchSize?: number;
};

/** The relay's 1 MB, with room for the JSON around the rows. */
const PUSH_BYTES = 768 * 1024;

/** A new rotation from the current epoch. */
export function startRotation(
  p: CryptoProvider,
  current: { epoch: number },
): RotationState {
  return {
    epoch: current.epoch + 1,
    dataKey: newDataKey(p),
    step: "begin",
    uploaded: 0,
    newWords: null,
  };
}

const stale = (error: unknown) =>
  error instanceof ApiError && error.code === "epoch_stale";

/** Runs the rotation from `state.step` to the end; resolves with new words when it made some. */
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

  if (state.step === "begin") {
    try {
      await deps.api.keysRotate({
        body: { phase: "begin", epoch: state.epoch },
      });
    } catch (error) {
      const me = stale(error) ? await deps.api.me() : null;
      if (me?.pocket.pendingKeyEpoch !== state.epoch) throw error;
    }
    await advance("upload");
  }

  if (state.step === "upload") {
    const keys = await deriveKeys(deps.provider, state.dataKey, state.epoch);
    const all = deps.records();
    const size = deps.batchSize ?? 200;
    let at = Math.min(state.uploaded, all.length);
    deps.onProgress?.(all.length === 0 ? 1 : at / all.length);
    while (at < all.length) {
      const batch: SealedRecordWire[] = [];
      let bytes = 0;
      while (at + batch.length < all.length && batch.length < size) {
        const record = all[at + batch.length] as LocalRecord;
        const slot = await slotOf(deps.provider, keys, record.kind, record.id);
        const blob = await sealRecord(
          deps.provider,
          keys,
          { pocketId: deps.pocketId, slot, hlc: record.hlc },
          record,
        );
        const wire = {
          slot: bytesToBase64url(slot),
          epoch: state.epoch,
          hlc: record.hlc,
          blob: bytesToBase64url(blob),
        };
        const length = wire.blob.length + wire.hlc.length + 64;
        if (batch.length > 0 && bytes + length > PUSH_BYTES) break;
        batch.push(wire);
        bytes += length;
      }
      await deps.api.syncPush({ body: { records: batch } });
      at += batch.length;
      await advance("upload", { uploaded: at });
      deps.onProgress?.(at / all.length);
    }
    await advance("envelope");
  }

  if (state.step === "envelope") {
    const words = (await deps.words()) ?? state.newWords;
    let blob: Uint8Array;
    let newWords = state.newWords;
    if (words) {
      blob = await envelopeForWords(
        deps.provider,
        words,
        state.dataKey,
        state.epoch,
      );
    } else {
      const made = await newRecoveryWords(
        deps.provider,
        state.dataKey,
        state.epoch,
      );
      newWords = made.words;
      blob = made.envelope;
      // Saved before the upload of their envelope: the same words if resumed.
      await advance("envelope", { newWords });
    }
    await deps.api.keysEnvelopePut({
      body: {
        kind: "recovery",
        epoch: state.epoch,
        blob: bytesToBase64url(blob),
      },
    });
    await advance("commit", { newWords });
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

  await deps.switchKey({ dataKey: state.dataKey, epoch: state.epoch });
  await deps.save(null);
  return { newWords: state.newWords };
}
