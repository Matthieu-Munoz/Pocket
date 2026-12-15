// _Changer mes mots de récupération_ on the phone (recovery-phrase.md §
// Changing them): new words for the key this phone holds, their envelope in
// place of the Pocket's. The relay replaces an envelope only for the device
// that wrote it, or with `replaces`, the tag (`envelopeTag`) of the one
// stored now: read first (`GET keys/envelope`), so words another device put
// up meanwhile are never overwritten.
//
// The new words are kept before their envelope goes up (the server never
// holds an envelope no one can open), with the upload marked pending, its
// tag and the words they replace beside it (`PendingWords`): a retry (the
// next launch, the next visit to Réglages) sends the same tag. Refused (409
// `conflict`: the words changed elsewhere since): the previous words come
// back, nothing stays pending, never tried again, and the screen says
// `CONFLICT_MESSAGES.envelopeChanged`. A refusal after an upload that landed
// but lost its answer is no refusal: the new words open what the relay
// holds, so they stay.
//
// Words changed on another device: the ones kept here then open nothing;
// `forgetWordsChangedElsewhere` forgets them (at launch, when Réglages
// shows, when the app comes back), unless this phone's own change waits.
import {
  type ApiClient,
  ApiError,
  base64urlToBytes,
  bytesToBase64url,
  CONFLICT_MESSAGES,
  type CryptoProvider,
  dataKeyFromWords,
  envelopeForWords,
  envelopeTag,
  forgetWordsThatDontOpen,
  type Id,
  newPhrase,
  PhraseError,
  WrongWordsError,
} from "@pocket/shared";
import type { SecureStoreLike } from "@/data/local-store/key-store";
import type { KeptPhrase, PhraseVault } from "./phrase-vault";

export const PENDING_WORDS_ITEM = "pocket.phrase.pending.v1";
const OPTIONS = { requireAuthentication: false };

/** An envelope upload for new words that hasn't landed yet. */
export type PendingWords = {
  pocketId: Id;
  /** The tag of the envelope the new words replace; null: none was there. */
  replaces: string | null;
  /** The words they replace, put back if the relay refuses. */
  previous: KeptPhrase | null;
};

export type PendingWordsStore = {
  read(pocketId: Id): Promise<PendingWords | null>;
  save(pending: PendingWords): Promise<void>;
  clear(): Promise<void>;
};

/** The pending upload, one SecureStore item beside the words. */
export function createPendingWords(secure: SecureStoreLike): PendingWordsStore {
  return {
    async read(pocketId) {
      const raw = await secure.getItemAsync(PENDING_WORDS_ITEM, OPTIONS);
      if (raw === null) return null;
      try {
        const value = JSON.parse(raw) as { v?: number } & PendingWords;
        return value.v === 1 && value.pocketId === pocketId
          ? {
              pocketId: value.pocketId,
              replaces: value.replaces ?? null,
              previous: value.previous ?? null,
            }
          : null;
      } catch {
        return null;
      }
    },
    save: (pending) =>
      secure.setItemAsync(
        PENDING_WORDS_ITEM,
        JSON.stringify({ v: 1, ...pending }),
        OPTIONS,
      ),
    clear: () => secure.deleteItemAsync(PENDING_WORDS_ITEM, OPTIONS),
  };
}

/** The relay refused the new words' envelope: the words changed on another device. */
export class WordsChangedElsewhereError extends Error {
  constructor() {
    super(CONFLICT_MESSAGES.envelopeChanged);
    this.name = "WordsChangedElsewhereError";
  }
}

export type WordsChangeDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "keysEnvelopeGet" | "keysEnvelopePut">;
  /** The data key this phone holds, or null. */
  key(): Promise<{ pocketId: Id; dataKey: Uint8Array; epoch: number } | null>;
  vault: Pick<PhraseVault, "read" | "keep" | "forget">;
  pending: PendingWordsStore;
};

const refused = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 409 &&
  (error.code === "conflict" || error.code === "epoch_stale");

/** Whether the relay holds an envelope of `epoch` that these words open. */
async function wordsOpenStored(
  d: WordsChangeDeps,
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
  } catch (error) {
    if (error instanceof WrongWordsError || error instanceof PhraseError) {
      return false;
    }
    throw error;
  }
}

/**
 * The pending upload, if any: the kept words' envelope with the pending
 * tag. `none` when nothing was pending, `sent` once it landed; a refusal
 * puts the previous words back and throws `WordsChangedElsewhereError`;
 * offline, it stays pending and the error goes up.
 */
export async function uploadPendingWords(
  d: WordsChangeDeps,
): Promise<"none" | "sent"> {
  const key = await d.key();
  if (!key) return "none";
  const pending = await d.pending.read(key.pocketId);
  if (!pending) return "none";
  const kept = await d.vault.read(key.pocketId);
  if (!kept) {
    await d.pending.clear();
    return "none";
  }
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
        ...(pending.replaces === null ? {} : { replaces: pending.replaces }),
      },
    });
  } catch (error) {
    if (!refused(error)) throw error;
    // An earlier try that landed (its answer lost): the new words are it.
    if (await wordsOpenStored(d, kept.words, key.epoch)) {
      await d.pending.clear();
      return "sent";
    }
    if (pending.previous) {
      await d.vault.keep(key.pocketId, pending.previous.words, {
        noted: pending.previous.noted,
      });
    } else {
      await d.vault.forget();
    }
    await d.pending.clear();
    throw new WordsChangedElsewhereError();
  }
  await d.pending.clear();
  return "sent";
}

/**
 * New words for this phone's key, their envelope in place of the
 * Pocket's: resolves with them once it landed (the screen then shows them).
 * Offline before anything: nothing changes.
 */
export async function changeWords(d: WordsChangeDeps): Promise<string[]> {
  const key = await d.key();
  if (!key) throw new Error("keys: no key on this phone");
  // A change still pending goes first, with its own tag.
  await uploadPendingWords(d);
  const { envelope } = await d.api.keysEnvelopeGet();
  const replaces =
    envelope !== null && envelope.epoch === key.epoch
      ? envelopeTag(envelope.blob)
      : null;
  const previous = await d.vault.read(key.pocketId);
  const words = newPhrase(d.provider);
  // Marked first: killed before the words are kept, the retry sends the
  // previous words' envelope again (the same words, nothing lost).
  await d.pending.save({ pocketId: key.pocketId, replaces, previous });
  await d.vault.keep(key.pocketId, words);
  await uploadPendingWords(d);
  return words;
}

/**
 * The words kept on this phone forgotten when they no longer open the
 * Pocket's envelope (`GET keys/envelope`): another device changed them, or
 * rotated the key, so Réglages stops saying _Vérifiés_ (Y5). Not while this
 * phone's own change is pending: its new words aren't on the relay yet.
 * Whether it forgot them; offline, the error goes up and nothing changes.
 */
export async function forgetWordsChangedElsewhere(
  d: WordsChangeDeps,
): Promise<boolean> {
  const key = await d.key();
  if (!key) return false;
  if ((await d.pending.read(key.pocketId)) !== null) return false;
  let forgot = false;
  let tested: readonly string[] | null = null;
  await forgetWordsThatDontOpen({
    provider: d.provider,
    api: d.api,
    words: async () => {
      tested = (await d.vault.read(key.pocketId))?.words ?? null;
      return tested;
    },
    forgetWords: async () => {
      // Only the words it tested (C-4): a change this phone started while
      // the GET was out keeps its new words, and they aren't these.
      if ((await d.pending.read(key.pocketId)) !== null) return;
      const now = (await d.vault.read(key.pocketId))?.words ?? null;
      if (!sameWords(now, tested)) return;
      await d.vault.forget();
      forgot = true;
    },
  });
  return forgot;
}

const sameWords = (
  a: readonly string[] | null,
  b: readonly string[] | null,
): boolean =>
  a !== null &&
  b !== null &&
  a.length === b.length &&
  a.every((word, i) => word === b[i]);
