// The owner's migration and the Pocket's key (sign-in.md § The owner's
// migration): the phone makes the key only for a Pocket that has none, and
// puts the recovery envelope only where there is none. A Pocket that already
// has its key (another device's first run, an earlier migration elsewhere)
// is joined by pairing (`PocketHasKeyError`), never given a second key whose
// envelope would replace the one its words open.
import {
  type ApiClient,
  bytesToBase64url,
  type CryptoProvider,
  envelopeForWords,
  type Id,
  newPhrase,
  wordsOpenEnvelope,
} from "@pocket/shared";
import type { PhraseVault } from "./phrase-vault";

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
  await deps.api.keysEnvelopePut({
    body: { kind: "recovery", epoch, blob: bytesToBase64url(blob) },
  });
}
