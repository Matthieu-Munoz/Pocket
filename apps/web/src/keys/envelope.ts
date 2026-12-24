// The `recovery` envelope this browser puts up (local-first design §6.3,
// §6.5): always after the words that open it are kept here, so the server
// never holds an envelope no one can open. The upload is marked first and
// done again at the next open when it didn't land (the gate calls
// `uploadPendingEnvelope` each time the store is ready).
//
// - a new Pocket whose first device is this browser: its data key and 12
//   words (they wait on Home's banner);
// - _Changer mes mots de récupération_: new words for the same key, kept
//   as this browser keeps its key (remembered, or for the tab only).
//
// A new Pocket's first envelope holds the sync's push until it lands, and
// for good once refused (`@/local/first-envelope`): the records then move
// under the key pairing brings.
import {
  type ApiClient,
  ApiError,
  base64urlToBytes,
  bytesToBase64url,
  CONFLICT_MESSAGES,
  type CryptoProvider,
  dataKeyFromWords,
  ERROR_MESSAGES,
  envelopeForWords,
  envelopeTag,
  type Id,
  keyProofOf,
  newDataKey,
  newPhrase,
} from "@pocket/shared";
import type { KeyStore } from "@/local";
import {
  FIRST_ENVELOPE,
  pendingEnvelopeItem,
  REFUSED_ENVELOPE,
} from "@/local/first-envelope";
import { OlderServerKeyError } from "./key-errors";
import type { PhraseVault } from "./vault";
import { checkHeldWords } from "./words-held";

export type EnvelopeDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "keysEnvelopePut" | "keysEnvelopeGet" | "devicesKey">;
  vault: Pick<PhraseVault, "read" | "keep" | "forget" | "doubt">;
  keys: Pick<KeyStore, "recall" | "keep">;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  /** The vault changed (Home's banner, Réglages read it again). */
  changed(): void;
};

/**
 * The upload to do: `NEW` for a new Pocket's first envelope, `REFUSED` once
 * the relay refused it, else the tag of the envelope the new words replace
 * (`PUT keys/envelope`'s `replaces`), so an envelope another device put up
 * meanwhile is never overwritten.
 */
const pendingEnvelope = (pocketId: Id) => pendingEnvelopeItem(pocketId);
const NEW = FIRST_ENVELOPE;
const REFUSED = REFUSED_ENVELOPE;

/** The 409 a refused first envelope answers at every later open. */
const refusedError = () =>
  new ApiError(409, "conflict", CONFLICT_MESSAGES.envelopeChanged);

/**
 * The records moved under the Pocket's key (pairing over a refused first
 * envelope): the push may go again.
 */
export function clearRefusedEnvelope(
  storage: Pick<Storage, "getItem" | "removeItem">,
  pocketId: Id,
): void {
  if (storage.getItem(pendingEnvelope(pocketId)) === REFUSED) {
    storage.removeItem(pendingEnvelope(pocketId));
  }
}

/** Whether the relay holds an envelope of `epoch` these words open (an upload that landed). */
async function wordsOpenStored(
  d: EnvelopeDeps,
  words: readonly string[],
  epoch: number,
): Promise<boolean> {
  const { envelope } = await d.api.keysEnvelopeGet();
  if (envelope === null || envelope.epoch !== epoch) return false;
  try {
    await dataKeyFromWords(
      d.provider,
      words,
      base64urlToBytes(envelope.blob),
      envelope.epoch,
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * The relay refused the envelope: another device's is there (two first runs
 * at once: this browser's key isn't the Pocket's), or it changed since this
 * browser read it.
 */
export const changedElsewhere = (error: unknown): boolean =>
  error instanceof ApiError &&
  error.status === 409 &&
  error.code === "conflict";

/** The Pocket's key is another one, for sure. */
const otherKey = (error: unknown): boolean =>
  error instanceof ApiError &&
  (error.code === "key_refused" || error.code === "epoch_stale");

/** The relay won't take the envelope as it is: its key or its Pocket has to change first. */
const refusedKey = (error: unknown): boolean =>
  error instanceof ApiError &&
  (error.code === "key_unconfirmed" ||
    error.code === "key_refused" ||
    error.code === "epoch_stale");

/**
 * A new Pocket whose first device is this browser (design §6.3): the data
 * key and the 12 words, kept on this browser (the words until noted: Home's
 * banner), the envelope marked to upload. Resolves with the key.
 */
export async function startNewPocket(
  d: EnvelopeDeps,
  pocketId: Id,
  epoch: number,
): Promise<{ dataKey: Uint8Array; epoch: number }> {
  const dataKey = newDataKey(d.provider);
  const words = newPhrase(d.provider);
  await d.vault.keep(pocketId, words, { remember: true });
  d.changed();
  await d.keys.keep(pocketId, { dataKey, epoch }, { remember: true });
  d.storage.setItem(pendingEnvelope(pocketId), NEW);
  return { dataKey, epoch };
}

/**
 * `startNewPocket` once per browser: two tabs of a new Pocket opened
 * together wait for each other (a Web Lock), and the later one takes the
 * key the first kept instead of making its own (two keys, and the store
 * sealed under one with the words of the other).
 */
export async function startNewPocketOnce(
  d: EnvelopeDeps,
  pocketId: Id,
  epoch: number,
): Promise<{ dataKey: Uint8Array; epoch: number }> {
  const make = async () =>
    (await d.keys.recall(pocketId)) ?? startNewPocket(d, pocketId, epoch);
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  if (!locks) return make();
  return locks.request(`pocket-new-key-${pocketId}`, make);
}

/**
 * The marked envelope, for the words kept here and the key this browser
 * holds; once. Refused because the envelope changed elsewhere (409
 * conflict): not tried again, and the error goes up. A refused first
 * envelope stays marked (the push held) and answers the same 409 at every
 * later call, until the move under the Pocket's key clears it. A change's
 * refusal after an upload that landed (its answer lost) is no refusal.
 */
export async function uploadPendingEnvelope(
  d: EnvelopeDeps,
  pocketId: Id,
): Promise<void> {
  const pending = d.storage.getItem(pendingEnvelope(pocketId));
  if (pending === null) return;
  if (pending === REFUSED) throw refusedError();
  const [kept, key] = await Promise.all([
    d.vault.read(pocketId),
    d.keys.recall(pocketId),
  ]);
  if (!kept || !key) return;
  const blob = await envelopeForWords(
    d.provider,
    kept.words,
    key.dataKey,
    key.epoch,
  );
  try {
    await d.api.keysEnvelopePut({
      body: {
        kind: "recovery",
        epoch: key.epoch,
        blob: bytesToBase64url(blob),
        proof: await keyProofOf(d.provider, key.dataKey),
        ...(pending === NEW ? {} : { replaces: pending }),
      },
    });
  } catch (error) {
    if (changedElsewhere(error)) {
      if (pending === NEW) {
        // Another device's key is the Pocket's: held until the move.
        d.storage.setItem(pendingEnvelope(pocketId), REFUSED);
      } else if (await wordsOpenStored(d, kept.words, key.epoch)) {
        d.storage.removeItem(pendingEnvelope(pocketId));
        return;
      } else {
        d.storage.removeItem(pendingEnvelope(pocketId));
      }
    } else if (pending === NEW && otherKey(error)) {
      // The Pocket has a key already, and no envelope to say so.
      d.storage.setItem(pendingEnvelope(pocketId), REFUSED);
      throw refusedError();
    } else if (pending !== NEW && refusedKey(error)) {
      // New words the relay doesn't have yet: not shown as good meanwhile.
      await d.vault.doubt(pocketId, true);
      d.changed();
    }
    throw error;
  }
  d.storage.removeItem(pendingEnvelope(pocketId));
  if (kept.doubted) {
    await d.vault.doubt(pocketId, false);
    d.changed();
  }
}

/**
 * _Changer_: once the relay says this browser holds the Pocket's key, new
 * words kept first (as this browser keeps its key), the
 * upload marked, then their envelope up. Closed or offline after the keep,
 * the next open uploads it; the old words keep opening the server copy
 * until then. Refused, the words held before come back at once. Never over an
 * envelope older than this browser's key.
 */
export async function changeWords(
  d: EnvelopeDeps,
  pocketId: Id,
  { remember }: { remember: boolean },
): Promise<void> {
  const key = await d.keys.recall(pocketId);
  if (!key) throw new Error("keys: no key on this browser");
  // The envelope the new words replace, read first: the relay refuses the
  // upload if another device changed it since.
  const [{ envelope }, before] = await Promise.all([
    d.api.keysEnvelopeGet(),
    d.vault.read(pocketId),
  ]);
  if (envelope !== null && envelope.epoch < key.epoch)
    throw new OlderServerKeyError();
  // Asked before any word is made: refused after, words that open nothing
  // would have been shown.
  await d.api
    .devicesKey({
      body: {
        epoch: key.epoch,
        proof: await keyProofOf(d.provider, key.dataKey),
      },
    })
    .then(({ confirmed }) => {
      if (!confirmed && envelope !== null)
        throw new ApiError(
          409,
          "key_unconfirmed",
          ERROR_MESSAGES.key_unconfirmed,
        );
    });
  const replaces =
    envelope !== null && envelope.epoch === key.epoch
      ? envelopeTag(envelope.blob)
      : NEW;
  const words = newPhrase(d.provider);
  await d.vault.keep(pocketId, words, { remember });
  d.changed();
  d.storage.setItem(pendingEnvelope(pocketId), replaces);
  try {
    await uploadPendingEnvelope(d, pocketId);
  } catch (error) {
    if (changedElsewhere(error) || refusedKey(error)) {
      // Refused: the words this browser held before come back.
      d.storage.removeItem(pendingEnvelope(pocketId));
      if (before) {
        await d.vault.keep(pocketId, before.words, {
          ...before,
          remember,
        });
      } else {
        await d.vault.forget(pocketId);
      }
      d.changed();
    }
    throw error;
  }
}

/**
 * The words this browser keeps, checked against the Pocket's envelope (`GET
 * keys/envelope`): when another device changed them or rotated the key, they
 * are marked as to check, and Réglages stops saying _Notés_ (Y5). Not while
 * this browser's own upload waits (new words, a new Pocket's first
 * envelope): its words aren't on the relay yet. Whether they still show as
 * good; offline, the error goes up and nothing changes.
 */
export async function checkWordsChangedElsewhere(
  d: EnvelopeDeps,
  pocketId: Id,
): Promise<boolean> {
  if (d.storage.getItem(pendingEnvelope(pocketId)) !== null) return true;
  return checkHeldWords(d, pocketId);
}
