// _Changer mes mots de récupération_: new words for the same key. The server
// is asked first, then they are made, kept beside the ones in use
// (`PhraseVault.next`) and shown (/phrase/new). Only _C’est noté_ puts up the
// envelope that replaces the old one. Until then the old words open the
// budget, and leaving the page changes nothing.
//
// After a failure, only the server's refusal says that nothing changed: with
// no answer, the envelope may be in place, or still on its way whatever the
// server holds now. The words then stay `sent` until it is known. One tab at
// a time (a Web Lock), and the settling too: at the next opening (launch.ts)
// and in Réglages (words-check.ts).
import {
  ApiError,
  bytesToBase64url,
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  envelopeForWords,
  envelopeTag,
  type Id,
  keyProofOf,
  newPhrase,
} from "@pocket/shared";
import { pendingEnvelopeItem } from "@/local/first-envelope";
import {
  changedElsewhere,
  type EnvelopeUploadDeps,
  otherKey,
  refusedKey,
  uploadPendingEnvelope,
  wordsOpenStored,
} from "./envelope";
import { unanswered } from "./gate-logic";
import { keysErrorMessage, OlderServerKeyError } from "./key-errors";
import { NEW_WORDS } from "./new-words-copy";
import { remembersKey } from "./remember";
import { rotationWords } from "./rotation-key";
import type { NextWords } from "./vault";
import { checkHeldWords } from "./words-held";

type NewWordsDeps = EnvelopeUploadDeps;

/** The new words aren't in use (`unchanged`), or nobody can say yet. They stay, to try again with. */
export class NewWordsError extends Error {
  constructor(
    readonly unchanged: boolean,
    override readonly cause: unknown,
  ) {
    super("keys: the new words aren't in place");
    this.name = "NewWordsError";
  }
}

/** Which words open the budget now, in a sentence. */
export function newWordsMessage(error: unknown): string {
  if (otherKey(error)) return NEW_WORDS.addAgain;
  if (!(error instanceof NewWordsError)) return keysErrorMessage(error);
  if (!error.unchanged) return NEW_WORDS.unsure;
  const why = refusedKey(error.cause)
    ? keysErrorMessage(error.cause)
    : NEW_WORDS.retry;
  return `${NEW_WORDS.unchanged} ${why}`;
}

/** The server answered no: this very request changed nothing, now or later. */
const refusal = (error: unknown): boolean =>
  error instanceof ApiError &&
  error.status >= 400 &&
  error.status !== 408 &&
  !unanswered(error);

function oneAtATime<T>(pocketId: Id, run: () => Promise<T>): Promise<T> {
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  return locks ? locks.request(`pocket-new-words-${pocketId}`, run) : run();
}

async function keyOf(d: NewWordsDeps, pocketId: Id) {
  const key = await d.keys.recall(pocketId);
  if (!key) throw new Error("keys: no key on this browser");
  return key;
}

/** The server's envelope opens with them: they are this browser's words, noted. */
async function inPlace(
  d: NewWordsDeps,
  pocketId: Id,
  words: readonly string[],
): Promise<void> {
  await d.vault.keep(pocketId, words, {
    remember: remembersKey(pocketId),
    noted: true,
  });
  d.storage.removeItem(pendingEnvelopeItem(pocketId));
  d.changed();
}

/** Their envelope, up and in place, or which words count is what it fails with. */
async function send(
  d: NewWordsDeps,
  pocketId: Id,
  next: NextWords,
): Promise<void> {
  const { dataKey, epoch } = await keyOf(d, pocketId);
  const { words, replaces } = next;
  const keep = (sent: boolean) =>
    d.vault.setNext(
      pocketId,
      { words, replaces, sent },
      { remember: remembersKey(pocketId) },
    );
  const blob = await envelopeForWords(d.provider, words, dataKey, epoch);
  const proof = await keyProofOf(d.provider, dataKey);
  await keep(true);
  try {
    await d.api.keysEnvelopePut({
      body: {
        kind: "recovery",
        epoch,
        blob: bytesToBase64url(blob),
        proof,
        ...(replaces === null ? {} : { replaces }),
      },
    });
  } catch (error) {
    const open = await wordsOpenStored(d, words, epoch).catch(() => null);
    if (!open) {
      if (otherKey(error) || (open === false && changedElsewhere(error))) {
        // Another device's words are in place, or its key: these replace nothing.
        if (otherKey(error)) await d.vault.doubt(pocketId, true);
        await d.vault.setNext(pocketId, null, {
          remember: remembersKey(pocketId),
        });
        d.changed();
        throw error;
      }
      // An earlier try without an answer may still land.
      const unchanged = refusal(error) && !next.sent;
      if (unchanged) await keep(false);
      d.changed();
      throw new NewWordsError(unchanged, error);
    }
  }
  await inPlace(d, pocketId, words);
}

/** Null: nothing to say. Else words sent earlier are in place, and that is said. */
async function settle(d: NewWordsDeps, pocketId: Id): Promise<string | null> {
  const next = await d.vault.next(pocketId);
  if (!next) return null;
  const { epoch } = await keyOf(d, pocketId);
  if (await wordsOpenStored(d, next.words, epoch))
    await inPlace(d, pocketId, next.words);
  else if (next.sent) await send(d, pocketId, next);
  else return null;
  return NEW_WORDS.changed;
}

/**
 * New words noted here whose answer never came: in place already, or sent
 * now. Resolves with what to say, or null; rejects when nobody can tell yet.
 */
export function settleNewWords(
  d: NewWordsDeps,
  pocketId: Id,
): Promise<string | null> {
  return oneAtATime(pocketId, () =>
    settle(d, pocketId).catch((error: unknown) => {
      if (changedElsewhere(error)) return keysErrorMessage(error);
      if (otherKey(error)) return NEW_WORDS.addAgain;
      throw error;
    }),
  );
}

/**
 * _Changer_: once the server says this browser holds the Pocket's key, new
 * words wait beside the ones in use; the ones already waiting, if any, stay
 * the same. Never over an envelope older than this browser's key. Resolves
 * with null when they are to be shown, or with what to say when words sent
 * earlier turn out to be in place.
 */
export function proposeWords(
  d: NewWordsDeps,
  pocketId: Id,
): Promise<string | null> {
  return oneAtATime(pocketId, async () => {
    const said = await settle(d, pocketId);
    if (said) return said;
    // This browser's own first envelope, before one that replaces it.
    await uploadPendingEnvelope(d, pocketId);
    const key = await keyOf(d, pocketId);
    const { envelope } = await d.api.keysEnvelopeGet();
    if (envelope !== null && envelope.epoch < key.epoch)
      throw new OlderServerKeyError();
    const { confirmed } = await d.api.devicesKey({
      body: {
        epoch: key.epoch,
        proof: await keyProofOf(d.provider, key.dataKey),
      },
    });
    if (!confirmed && envelope !== null)
      throw new ApiError(
        409,
        "key_unconfirmed",
        ERROR_MESSAGES.key_unconfirmed,
      );
    const waiting = await d.vault.next(pocketId);
    await d.vault.setNext(
      pocketId,
      {
        words: waiting?.words ?? newPhrase(d.provider),
        replaces: envelope && envelopeTag(envelope.blob),
      },
      { remember: remembersKey(pocketId) },
    );
    d.changed();
    return null;
  });
}

/**
 * _C’est noté_ on the new words: they replace the old ones. `shown` are the ones the page has: another tab may have put them in
 * place already, or found others there.
 */
export function takeNewWords(
  d: NewWordsDeps,
  pocketId: Id,
  shown: readonly string[],
): Promise<void> {
  return oneAtATime(pocketId, async () => {
    const next = await d.vault.next(pocketId);
    const same = next?.words.join(" ") === shown.join(" ");
    const { epoch } = await keyOf(d, pocketId);
    let open: boolean;
    try {
      open = await wordsOpenStored(d, shown, epoch);
    } catch (error) {
      // Nothing sent now; an earlier try may have gone through.
      throw new NewWordsError(same && !next?.sent, error);
    }
    if (open) return inPlace(d, pocketId, shown);
    if (!next || !same)
      throw new ApiError(409, "conflict", CONFLICT_MESSAGES.envelopeChanged);
    await send(d, pocketId, next);
  });
}

/**
 * _Changer_ in Réglages: the page to go to, or what to say. Words a change of
 * key made wait to be noted: they come first.
 */
export async function startNewWords(
  d: NewWordsDeps,
  pocketId: Id,
): Promise<{ say: string } | { go: string }> {
  if (rotationWords(pocketId)) return { go: "/phrase" };
  const say = await proposeWords(d, pocketId).catch((error: unknown) => {
    if (error instanceof NewWordsError || otherKey(error))
      return newWordsMessage(error);
    throw error;
  });
  return say ? { say } : { go: "/phrase/new" };
}

/**
 * The words this browser keeps, checked against the Pocket's envelope (`GET
 * keys/envelope`): when another device changed them or rotated the key, they
 * are marked as to check, and Réglages stops saying _Notés_ (Y5). New ones
 * sent from here are settled first. Not while this browser's own upload waits
 * (a new Pocket's first envelope): its words aren't on the relay yet; nor
 * while a change of key's wait to be noted, which open nothing until then.
 * Resolves with what to say, or null; offline, the error goes up and nothing
 * changes.
 */
export async function checkWords(
  d: NewWordsDeps,
  pocketId: Id,
): Promise<string | null> {
  if (rotationWords(pocketId)) return null;
  const said = await settleNewWords(d, pocketId);
  if (d.storage.getItem(pendingEnvelopeItem(pocketId)) === null)
    await checkHeldWords(d, pocketId);
  return said;
}
