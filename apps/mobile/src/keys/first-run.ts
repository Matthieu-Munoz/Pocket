// The Android first run's work (sign-in.md § First run, _Où garder ton
// budget ?_; local-first design §6.3): this phone registered as a device, a
// new data key, the store opened with it; synced, the 12 words and their
// envelope; on this phone only, no words and Cloud Sync off, the server
// told (`POST pocket/sync-mode {local, this phone}`), so other devices get
// the data-home screen. Only for a new Pocket (the shared `keyRoute`: no
// words yet and no other live device): any other is joined by pairing
// (`NotNewPocketError`), never given a second key. Nor the legacy owner's
// Pocket before its migration, as on the web: the owner's Phase 6 phone
// migrates it and makes its key, so a phone of the owner's without that
// data pairs (the export answers 200 to the owner, 403 to anyone else).
// Safe to run again after a failure (offline at the upload): the key and
// the words already kept are reused, never made twice, and an envelope
// another device put meanwhile is never overwritten.
//
// The push waits from before the store opens until the first envelope is
// on the relay (`firstEnvelope`): two first runs at once each make a key,
// and the relay takes one envelope only (409 `conflict` for the other, sent
// without `replaces`). The refused phone never tries again: it pairs, and
// what it wrote moves under the key it gets (`handover.ts`), so no record
// sealed with its own key ever reaches the others' quarantine.
import {
  type ApiClient,
  ApiError,
  bytesToBase64url,
  type CryptoProvider,
  envelopeForWords,
  type Id,
  type KeyRoute,
  keyProofOf,
  keyRoute,
  type MeResponse,
  newDataKey,
  newPhrase,
  type SyncMode,
  wordsOpenEnvelope,
} from "@pocket/shared";
import type { FirstEnvelope } from "@/data/local-store";
import type { DataKeyEntry } from "@/data/local-store/key-store";
import type { PhraseVault } from "./phrase-vault";
import { type DeviceKeyVault, ensurePhoneDevice } from "./this-device";

export type FirstRunChoice = "synced" | "thisPhone";

export type FirstRunDeps = {
  provider: CryptoProvider;
  api: Pick<
    ApiClient,
    | "me"
    | "devicesRegister"
    | "keysEnvelopeGet"
    | "keysEnvelopePut"
    | "pocketSyncMode"
    | "legacyExport"
  >;
  /** This phone's label (_Pixel 8_). */
  label: string;
  /** Where this phone keeps its own pair. */
  deviceKeys: DeviceKeyVault;
  vault: Pick<PhraseVault, "read" | "keep">;
  /** The key already kept on this phone, if any. */
  currentKey(): Promise<Pick<DataKeyEntry, "dataKey" | "epoch"> | null>;
  startWithKey(entry: DataKeyEntry): Promise<unknown>;
  setSyncMode(mode: SyncMode): Promise<void>;
  /** The Pocket's epoch as the server answers it, when it isn't the key's (`LocalController.adoptEpoch`). */
  adoptEpoch(epoch: number): Promise<void>;
  /** The new Pocket's first envelope (the push waits while set). */
  firstEnvelope(pocketId: Id, state: FirstEnvelope | null): Promise<void>;
  choice: FirstRunChoice;
};

/** The relay refused the envelope: another device's is there (409 `conflict`). */
export const envelopeRefused = (error: unknown): boolean =>
  error instanceof ApiError &&
  error.status === 409 &&
  error.code === "conflict";

/** The Pocket already exists (its words, another device, or sync off elsewhere): this phone pairs. */
export class NotNewPocketError extends Error {
  readonly route: Exclude<KeyRoute, "newPocket">;
  constructor(route: Exclude<KeyRoute, "newPocket">) {
    super(`keys: not a new Pocket (${route})`);
    this.name = "NotNewPocketError";
    this.route = route;
  }
}

/**
 * Whether this account owns the legacy (Phase 6) data: `GET
 * legacy/export.json` answers it, and 403 to anyone else. Any other failure
 * (offline) throws: no answer, never a new Pocket.
 */
export async function isLegacyOwner(
  api: Pick<ApiClient, "legacyExport">,
): Promise<boolean> {
  try {
    await api.legacyExport();
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return false;
    throw error;
  }
}

/** The shared `keyRoute`, the legacy owner asked only when the Pocket would be new. */
async function routeOf(
  api: Pick<ApiClient, "legacyExport">,
  me: MeResponse,
  hasEnvelope: boolean,
): Promise<KeyRoute> {
  const route = keyRoute(me, hasEnvelope);
  if (route !== "newPocket") return route;
  return keyRoute(me, hasEnvelope, { legacyOwner: await isLegacyOwner(api) });
}

/**
 * Where `/first-run` goes for this Pocket (checked again by `startPocket`).
 * The phone is registered first: the relay answers keys to the Pocket's
 * devices only (a new phone's `GET keys/envelope` is refused).
 */
export async function firstRunRoute(deps: {
  api: Pick<
    ApiClient,
    "me" | "devicesRegister" | "keysEnvelopeGet" | "legacyExport"
  >;
  provider: CryptoProvider;
  label: string;
  deviceKeys: DeviceKeyVault;
}): Promise<KeyRoute> {
  const { me } = await ensurePhoneDevice(deps);
  return routeOf(deps.api, me, await hasEnvelope(deps.api, me));
}

/**
 * Whether the Pocket has its recovery envelope. With sync off there is none
 * (turning it off deleted them) and the relay refuses to be asked (409
 * `sync_off`): `keyRoute` then sends a phone that isn't the home to the
 * data home (local-only, found on the emulator).
 */
async function hasEnvelope(
  api: Pick<ApiClient, "keysEnvelopeGet">,
  me: MeResponse,
): Promise<boolean> {
  if (me.pocket.syncMode === "local") return false;
  const { envelope } = await api.keysEnvelopeGet();
  return envelope !== null;
}

export async function startPocket(
  deps: FirstRunDeps,
): Promise<{ pocketId: Id; words: string[] | null }> {
  const { me, deviceId } = await ensurePhoneDevice(deps);
  const pocketId = me.pocket.id;
  let key = await deps.currentKey();
  if (!key) {
    // Checked again right before the key is made (the screen's check may
    // be old): a Pocket that has its words, another device or the legacy
    // owner's data pairs.
    const route = await routeOf(deps.api, me, await hasEnvelope(deps.api, me));
    if (route !== "newPocket") throw new NotNewPocketError(route);
    const fresh = {
      dataKey: newDataKey(deps.provider),
      epoch: me.pocket.keyEpoch,
    };
    // Before the store opens: nothing sealed with this key goes up before
    // its envelope.
    await deps.firstEnvelope(pocketId, "pending");
    await deps.startWithKey({ pocketId, deviceId, ...fresh });
    key = fresh;
  }
  const proof = await keyProofOf(deps.provider, key.dataKey);
  if (deps.choice === "thisPhone") {
    const info = await deps.api.pocketSyncMode({
      body: { mode: "local", homeDeviceId: deviceId, proof },
    });
    await deps.setSyncMode("local");
    await deps.adoptEpoch(info.keyEpoch);
    await deps.firstEnvelope(pocketId, null);
    return { pocketId, words: null };
  }
  let words = (await deps.vault.read(pocketId))?.words ?? null;
  // Run again: an envelope already there is this phone's own (its words
  // open it: nothing to send) or another device's, never overwritten.
  const { envelope } = await deps.api.keysEnvelopeGet();
  if (envelope !== null) {
    if (words && (await wordsOpenEnvelope(deps.provider, deps.api, words))) {
      await deps.firstEnvelope(pocketId, null);
      return { pocketId, words };
    }
    await deps.firstEnvelope(pocketId, "refused");
    throw new NotNewPocketError("pair");
  }
  if (!words) {
    words = newPhrase(deps.provider);
    await deps.vault.keep(pocketId, words);
  }
  const blob = await envelopeForWords(
    deps.provider,
    words,
    key.dataKey,
    key.epoch,
  );
  try {
    // No `replaces`: a new Pocket's first envelope, never over another's.
    await deps.api.keysEnvelopePut({
      body: {
        kind: "recovery",
        epoch: key.epoch,
        blob: bytesToBase64url(blob),
        proof,
      },
    });
  } catch (error) {
    if (envelopeRefused(error)) {
      await deps.firstEnvelope(pocketId, "refused");
      throw new NotNewPocketError("pair");
    }
    throw error;
  }
  await deps.firstEnvelope(pocketId, null);
  return { pocketId, words };
}
