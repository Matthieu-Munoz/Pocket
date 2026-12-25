// The owner's migration and the Pocket's key (sign-in.md § The owner's
// migration): the phone makes the key only for a Pocket that has none, and
// puts the recovery envelope only where there is none. A Pocket that already
// has its key (another device's first run, an earlier migration elsewhere)
// is joined by pairing (`PocketHasKeyError`), never given a second key whose
// envelope would replace the one its words open. Until the envelope is up,
// the store the import fills holds its push (`firstEnvelope`, services.ts).
import {
  type ApiClient,
  ApiError,
  bytesToBase64url,
  type CryptoProvider,
  type ExportJson,
  envelopeForWords,
  type Id,
  keyProofOf,
  type MeResponse,
  newPhrase,
  wordsOpenEnvelope,
} from "@pocket/shared";
import type { PhraseVault } from "./phrase-vault";

/** The export refused (403): this account isn't the legacy data's owner. */
export class NotLegacyOwnerError extends Error {
  constructor() {
    super("keys: not the legacy data's owner");
    this.name = "NotLegacyOwnerError";
  }
}

/**
 * `GET legacy/export.json`, its 403 as `NotLegacyOwnerError`: the only
 * refusal that says the Phase 6 data isn't this account's (the relay's 403
 * to a device it doesn't know says nothing of it).
 */
export async function fetchLegacyExport(
  api: Pick<ApiClient, "legacyExport">,
): Promise<ExportJson> {
  try {
    return await api.legacyExport();
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      throw new NotLegacyOwnerError();
    }
    throw error;
  }
}

export class PocketHasKeyError extends Error {
  constructor() {
    super("keys: the Pocket already has its key");
    this.name = "PocketHasKeyError";
  }
}

/** Before the migration makes a key: the Pocket has no envelope and sync isn't off elsewhere. */
export async function assertPocketHasNoKey(
  api: Pick<ApiClient, "keysEnvelopeGet" | "me">,
): Promise<void> {
  const [{ envelope }, me] = await Promise.all([
    api.keysEnvelopeGet(),
    api.me(),
  ]);
  if (envelope !== null || me.pocket.syncMode === "local") {
    throw new PocketHasKeyError();
  }
}

/**
 * The migration's `makeKey`: the 12 words (kept first) and their envelope.
 * Safe to run again: an envelope its own words open is already done; one
 * they don't is another device's and is never overwritten.
 */
export async function makeMigrationKey(deps: {
  provider: CryptoProvider;
  api: Pick<ApiClient, "keysEnvelopeGet" | "keysEnvelopePut">;
  key: { pocketId: Id; dataKey: Uint8Array; epoch: number };
  vault: Pick<PhraseVault, "read" | "keep">;
}): Promise<void> {
  const { pocketId, dataKey, epoch } = deps.key;
  let words = (await deps.vault.read(pocketId))?.words ?? null;
  const { envelope } = await deps.api.keysEnvelopeGet();
  if (envelope !== null) {
    if (words && (await wordsOpenEnvelope(deps.provider, deps.api, words))) {
      return;
    }
    throw new PocketHasKeyError();
  }
  if (!words) {
    words = newPhrase(deps.provider);
    // Kept before their envelope goes up.
    await deps.vault.keep(pocketId, words);
  }
  const blob = await envelopeForWords(deps.provider, words, dataKey, epoch);
  try {
    // No `replaces`: the Pocket's first envelope, never over another's.
    await deps.api.keysEnvelopePut({
      body: {
        kind: "recovery",
        epoch,
        blob: bytesToBase64url(blob),
        proof: await keyProofOf(deps.provider, dataKey),
      },
    });
  } catch (error) {
    // Another device's envelope went up meanwhile (409 conflict): its key
    // is the Pocket's. Never tried again: this phone pairs.
    if (
      error instanceof ApiError &&
      error.status === 409 &&
      error.code === "conflict"
    ) {
      throw new PocketHasKeyError();
    }
    throw error;
  }
}

/**
 * The store the migration imports into: the open one, else a new one under
 * a new key, only for a Pocket that has none (`PocketHasKeyError`: this
 * phone pairs). The phone is registered first: the relay answers keys to
 * the Pocket's devices only, so a reinstalled phone (a new session, no
 * device yet) would be refused (403).
 */
export async function openMigrationStore<S>(deps: {
  open(): Promise<{ phase: string; store?: S }>;
  api: Pick<ApiClient, "keysEnvelopeGet" | "me">;
  ensureDevice(): Promise<{ me: MeResponse; deviceId: Id }>;
  newDataKey(): Uint8Array;
  start(entry: {
    pocketId: Id;
    deviceId: Id;
    epoch: number;
    dataKey: Uint8Array;
  }): Promise<S>;
}): Promise<S> {
  const phase = await deps.open();
  if (phase.phase === "ready" && phase.store !== undefined) return phase.store;
  const { me, deviceId } = await deps.ensureDevice();
  await assertPocketHasNoKey(deps.api);
  return deps.start({
    pocketId: me.pocket.id as Id,
    deviceId,
    epoch: me.pocket.keyEpoch,
    dataKey: deps.newDataKey(),
  });
}
