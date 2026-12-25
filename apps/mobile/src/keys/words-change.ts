// _Changer mes mots de récupération_ on the phone (recovery-phrase.md §
// Changing them): new words for the key this phone holds, their envelope in
// place of the Pocket's. The relay replaces an envelope only for the device
// that wrote it, or with `replaces`, the tag (`envelopeTag`) of the one
// stored now: read first (`GET keys/envelope`), so words another device put
// up meanwhile are never overwritten.
//
// The relay is asked first (`startWordsChange`): a Pocket whose key isn't
// confirmed takes no other envelope, and no words are made for it. The new
// words then wait in an item of their own, beside the Pocket's, which stay
// the kept ones: shown, left, asked again, they are the same and change
// nothing. _C’est noté_ sends their envelope (`noteWordsChange`), and only
// once it is on the relay do they take the kept ones' place. When the send
// fails, the relay is asked which words open its envelope: the new ones, it
// landed. Else only its refusal says that nothing changed. With no answer
// the envelope may still be on its way, whatever the relay holds now:
// `WordsUnsureError`, the change stays noted, and it is settled later
// (`resumeWordsChange`: in place, or sent again). Refused because the words
// changed elsewhere since: the new ones go, never tried again.
//
// An app before this one kept the new words at once, those they replaced
// beside the pending upload: `uploadPendingWords` still ends that one.
//
// Words that don't open the relay's envelope: changed on another device, or
// the relay's answer is wrong, and the phone can't tell. `checkKeptWords`
// marks them as to check (at launch, when Réglages shows, when the app comes
// back), unless this phone's own change waits; it never deletes them.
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
  newPhrase,
  PhraseError,
  WrongWordsError,
  wordsOpenEnvelope,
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

/** New words that aren't the Pocket's yet. */
export type WordsChange = {
  pocketId: Id;
  /** The key's: a change of key ends this one. */
  epoch: number;
  words: string[];
  /** The tag of the envelope they replace; null: none was there. */
  replaces: string | null;
  /** _C’est noté_ was tapped and its outcome isn't known: it is settled later. */
  noted: boolean;
};

export type PendingWordsStore = {
  read(pocketId: Id): Promise<PendingWords | null>;
  save(pending: PendingWords): Promise<void>;
  /** The change under way (`WordsChange`), in the same item. */
  change(pocketId: Id): Promise<WordsChange | null>;
  saveChange(change: WordsChange): Promise<void>;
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
        // `v` 2 is a change (`change` below).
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
    async change(pocketId) {
      const raw = await secure.getItemAsync(PENDING_WORDS_ITEM, OPTIONS);
      if (raw === null) return null;
      try {
        const { v, ...value } = JSON.parse(raw) as { v?: number } & WordsChange;
        return v === 2 &&
          value.pocketId === pocketId &&
          Array.isArray(value.words)
          ? value
          : null;
      } catch {
        return null;
      }
    },
    saveChange: (change) =>
      secure.setItemAsync(
        PENDING_WORDS_ITEM,
        JSON.stringify({ v: 2, ...change }),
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

/** The new words' envelope was sent, and nothing says whether it landed: both words are to keep. */
export class WordsUnsureError extends Error {
  constructor() {
    super("keys: the new words may be the Pocket's");
    this.name = "WordsUnsureError";
  }
}

export type WordsChangeDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "devicesKey" | "keysEnvelopeGet" | "keysEnvelopePut">;
  /** The data key this phone holds, or null. */
  key(): Promise<{ pocketId: Id; dataKey: Uint8Array; epoch: number } | null>;
  vault: Pick<PhraseVault, "read" | "keep" | "forget" | "doubt">;
  pending: PendingWordsStore;
  /** The kept words are a change of key's that isn't through (`keptWait`): nothing to check them against. */
  keptWait?(): Promise<boolean>;
};

const refused = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 409 &&
  (error.code === "conflict" || error.code === "epoch_stale");

/** The server answered that the key can't change anything (now, or with this one): nothing was stored. */
const keyRefused = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === "key_unconfirmed" || error.code === "key_refused");

/** The server said no to this very request: it changes nothing, now or later. No answer, a busy server and a broken one say nothing. */
const answeredNo = (error: unknown) =>
  error instanceof ApiError &&
  error.status >= 400 &&
  error.status < 500 &&
  error.status !== 408 &&
  error.status !== 429;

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
 * puts the previous words back and throws `WordsChangedElsewhereError`, or
 * the server's own answer when it is about the key (`key_unconfirmed`);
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
        proof: await keyProofOf(d.provider, key.dataKey),
        ...(pending.replaces === null ? {} : { replaces: pending.replaces }),
      },
    });
  } catch (error) {
    if (!refused(error) && !keyRefused(error)) throw error;
    // An earlier try that landed (its answer lost): the new words are it.
    if (await wordsOpenStored(d, kept.words, key.epoch)) {
      await d.pending.clear();
      return "sent";
    }
    // Refused, and nothing says the relay's envelope is right: the words
    // before are back, or with none before the new ones stay, to check.
    if (pending.previous) {
      await d.vault.keep(key.pocketId, pending.previous.words, {
        noted: pending.previous.noted,
      });
      if (pending.previous.doubted) await d.vault.doubt(key.pocketId, true);
    } else {
      await d.vault.doubt(key.pocketId, true);
    }
    await d.pending.clear();
    throw keyRefused(error) ? error : new WordsChangedElsewhereError();
  }
  await d.pending.clear();
  return "sent";
}

/**
 * New words for this phone's key, once the relay says it takes them: made,
 * and kept apart from the Pocket's. A change already under way keeps its
 * words, for the envelope there now. Null: words noted before turned out to
 * be in place, or went up now, and no others are made. Offline, or refused:
 * nothing changes.
 */
export async function startWordsChange(
  d: WordsChangeDeps,
): Promise<string[] | null> {
  if ((await d.key()) === null) throw new Error("keys: no key on this phone");
  // What an earlier try left ends first.
  await uploadPendingWords(d);
  if (await resumeWordsChange(d)) return null;
  const key = await d.key();
  if (!key) throw new Error("keys: no key on this phone");
  const { confirmed } = await d.api.devicesKey({
    body: {
      epoch: key.epoch,
      proof: await keyProofOf(d.provider, key.dataKey),
    },
  });
  if (!confirmed)
    throw new ApiError(409, "key_unconfirmed", ERROR_MESSAGES.key_unconfirmed);
  const { envelope } = await d.api.keysEnvelopeGet();
  const under = await d.pending.change(key.pocketId);
  const words = under?.words ?? newPhrase(d.provider);
  await d.pending.saveChange({
    pocketId: key.pocketId,
    epoch: key.epoch,
    words,
    replaces:
      envelope !== null && envelope.epoch === key.epoch
        ? envelopeTag(envelope.blob)
        : null,
    noted: false,
  });
  return words;
}

/** The new words are the Pocket's: they take the kept ones' place. Done again after a kill, the same. */
async function landed(d: WordsChangeDeps, change: WordsChange): Promise<void> {
  await d.vault.keep(change.pocketId, change.words, { noted: true });
  await d.pending.clear();
}

/** Sends the change's envelope, marked first; ends it, or says why it hasn't. */
async function sendWordsChange(
  d: WordsChangeDeps,
  key: { dataKey: Uint8Array; epoch: number },
  change: WordsChange,
): Promise<void> {
  const blob = await envelopeForWords(
    d.provider,
    change.words,
    key.dataKey,
    key.epoch,
  );
  const proof = await keyProofOf(d.provider, key.dataKey);
  await d.pending.saveChange({ ...change, noted: true });
  try {
    await d.api.keysEnvelopePut({
      body: {
        kind: "recovery",
        epoch: key.epoch,
        blob: bytesToBase64url(blob),
        proof,
        ...(change.replaces === null ? {} : { replaces: change.replaces }),
      },
    });
  } catch (error) {
    const there = await wordsOpenStored(d, change.words, key.epoch).catch(
      () => null,
    );
    if (!there) {
      if (refused(error) && there === false) {
        await d.pending.clear();
        throw new WordsChangedElsewhereError();
      }
      // An earlier try without an answer (`change.noted`) may still land.
      if (!answeredNo(error) || refused(error) || change.noted)
        throw new WordsUnsureError();
      await d.pending.saveChange({ ...change, noted: false });
      throw error;
    }
  }
  await landed(d, change);
}

/**
 * _C’est noté_ for a change's new words: resolves once they are the
 * Pocket's. Rejects with the reason, the same words still there to try again
 * (`WordsUnsureError`: sent, and nobody knows yet), or with
 * `WordsChangedElsewhereError`, the change gone.
 */
export async function noteWordsChange(
  d: WordsChangeDeps,
  /** Those the person has just noted. */
  words: readonly string[],
): Promise<void> {
  const key = await d.key();
  const change = key && (await d.pending.change(key.pocketId));
  // Ended meanwhile, the app back in front: they are the Pocket's.
  if (key && !change) {
    const kept = await d.vault.read(key.pocketId);
    if (kept?.noted && kept.words.join(" ") === words.join(" ")) return;
  }
  if (!key || !change) throw new WordsChangedElsewhereError();
  if (change.epoch !== key.epoch) {
    await d.pending.clear();
    throw new WordsChangedElsewhereError();
  }
  await sendWordsChange(d, key, change).catch((error: unknown) => {
    // Nothing went up this time; an earlier try may have.
    if (change.noted && !(error instanceof WordsChangedElsewhereError))
      throw new WordsUnsureError();
    throw error;
  });
}

/**
 * A change an earlier launch left: ended when its words open the relay's
 * envelope, sent again when they were noted and aren't there, and left as it
 * is when they were only shown. Whether the new words took the others' place
 * now. Offline, the error goes up and nothing moves.
 */
export async function resumeWordsChange(d: WordsChangeDeps): Promise<boolean> {
  const key = await d.key();
  const change = key && (await d.pending.change(key.pocketId));
  if (!key || !change) return false;
  if (await wordsOpenStored(d, change.words, key.epoch)) {
    await landed(d, change);
    return true;
  }
  if (change.epoch !== key.epoch) {
    await d.pending.clear();
    if (change.noted) throw new WordsChangedElsewhereError();
    return false;
  }
  if (!change.noted) return false;
  await sendWordsChange(d, key, change);
  return true;
}

/**
 * The words kept on this phone checked against the Pocket's envelope (`GET
 * keys/envelope`), and marked as to check while they don't open it, so
 * Réglages stops saying _Notés_ (Y5). Not while the kept words' own upload is
 * pending, nor while a noted change's outcome isn't known, nor while they are
 * a key change's that isn't through. Whether the mark changed; offline, the error goes up and nothing changes.
 */
export async function checkKeptWords(d: WordsChangeDeps): Promise<boolean> {
  const key = await d.key();
  if (!key) return false;
  const waits = async () =>
    (await d.pending.read(key.pocketId)) !== null ||
    (await d.pending.change(key.pocketId))?.noted === true ||
    (await d.keptWait?.()) === true;
  if (await waits()) return false;
  const tested = await d.vault.read(key.pocketId);
  if (!tested) return false;
  const doubted = !(await wordsOpenEnvelope(d.provider, d.api, tested.words));
  if (doubted === (tested.doubted === true)) return false;
  // Only the words it tested (C-4): a change this phone started while the
  // GET was out keeps its new words, and they aren't these.
  if (await waits()) return false;
  const now = (await d.vault.read(key.pocketId))?.words;
  if (!now || now.join(" ") !== tested.words.join(" ")) return false;
  await d.vault.doubt(key.pocketId, doubted);
  return true;
}
