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
import {
  type ApiClient,
  bytesToBase64url,
  type CryptoProvider,
  envelopeForWords,
  type Id,
  newDataKey,
  newPhrase,
} from "@pocket/shared";
import type { KeyStore } from "@/local";
import type { PhraseVault } from "./vault";

export type EnvelopeDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "keysEnvelopePut">;
  vault: Pick<PhraseVault, "read" | "keep">;
  keys: Pick<KeyStore, "recall" | "keep">;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  /** The vault changed (Home's banner, Réglages read it again). */
  changed(): void;
};

const pendingEnvelope = (pocketId: Id) => `pocket.keys.envelope.${pocketId}`;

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
  d.storage.setItem(pendingEnvelope(pocketId), "1");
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

/** The marked envelope, for the words kept here and the key this browser holds; once. */
export async function uploadPendingEnvelope(
  d: EnvelopeDeps,
  pocketId: Id,
): Promise<void> {
  if (d.storage.getItem(pendingEnvelope(pocketId)) === null) return;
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
  await d.api.keysEnvelopePut({
    body: { kind: "recovery", epoch: key.epoch, blob: bytesToBase64url(blob) },
  });
  d.storage.removeItem(pendingEnvelope(pocketId));
}

/**
 * _Changer_: new words kept first (as this browser keeps its key), the
 * upload marked, then their envelope up. Closed or offline after the keep,
 * the next open uploads it; the old words keep opening the server copy
 * until then.
 */
export async function changeWords(
  d: EnvelopeDeps,
  pocketId: Id,
  { remember }: { remember: boolean },
): Promise<void> {
  const key = await d.keys.recall(pocketId);
  if (!key) throw new Error("keys: no key on this browser");
  const words = newPhrase(d.provider);
  await d.vault.keep(pocketId, words, { remember });
  d.changed();
  d.storage.setItem(pendingEnvelope(pocketId), "1");
  await uploadPendingEnvelope(d, pocketId);
}
