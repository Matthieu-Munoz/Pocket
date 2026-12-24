// The words of a key change (devices.md § Key rotation). A phone whose kept
// words open the Pocket's envelope keeps them, and nothing is shown. Else
// the change makes new ones, and waits before anything of it is sent: they
// are shown (`/phrase`) and noted first. Until then the key and the words
// before stay the Pocket's, and the change is saved with its words. So at
// every moment some words the person has seen open the budget.
import {
  type ApiClient,
  type CryptoProvider,
  type Id,
  newPhrase,
  type RotationState,
  wordsOpenEnvelope,
} from "@pocket/shared";
import type { KeptPhrase, PhraseVault } from "./phrase-vault";
import type { RotationStore } from "./rotation-store";

/** The change waits for its new words to be noted: saved, nothing of it lost. */
export class WordsToNoteError extends Error {
  constructor() {
    super("keys: the new words wait to be noted");
    this.name = "WordsToNoteError";
  }
}

const same = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((word, i) => word === b[i]);

const isNoted = (state: RotationState, kept: KeptPhrase | null): boolean =>
  state.newWords !== null &&
  kept?.noted === true &&
  same(kept.words, state.newWords);

export type RotationWordsDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "keysEnvelopeGet"> & {
    me(): Promise<{ pocket: { keyEpoch: number } }>;
  };
  vault: Pick<PhraseVault, "read">;
  rotations: Pick<RotationStore, "save">;
};

/**
 * The state to go on with, its words settled; `WordsToNoteError` while new
 * ones wait. Rejects offline, nothing changed.
 */
export async function withWords(
  d: RotationWordsDeps,
  state: RotationState,
  pocketId: Id,
): Promise<RotationState> {
  if (state.step === "switch") return state;
  const kept = await d.vault.read(pocketId);
  if (state.step === "commit") {
    if (state.newWords === null) return state;
    // Its answer was lost: the new key is the Pocket's, the change ends, and
    // its words wait on Home like any not noted yet.
    if ((await d.api.me()).pocket.keyEpoch >= state.epoch) return state;
  }
  // After a wait, what changed meanwhile goes up again before the commit.
  const upTo = (next: RotationState): RotationState =>
    next.step === "envelope" || next.step === "commit"
      ? { ...next, step: "upload" }
      : next;
  if (isNoted(state, kept)) return upTo(state);
  if (
    kept &&
    !(state.newWords && same(kept.words, state.newWords)) &&
    (await wordsOpenEnvelope(d.provider, d.api, kept.words))
  )
    return state.newWords === null ? state : upTo({ ...state, newWords: null });
  await d.rotations.save(
    upTo({ ...state, newWords: state.newWords ?? newPhrase(d.provider) }),
  );
  throw new WordsToNoteError();
}

/** `RotationDeps.keepWords`: new words go on only once noted. */
export async function onlyNoted(
  vault: Pick<PhraseVault, "read">,
  pocketId: Id,
  words: readonly string[],
): Promise<void> {
  const kept = await vault.read(pocketId);
  if (!kept?.noted || !same(kept.words, words)) throw new WordsToNoteError();
}

/** The new words a saved change waits to have noted, or null. */
export async function waitingWords(d: {
  rotations: Pick<RotationStore, "read">;
  vault: Pick<PhraseVault, "read">;
  pocketId: Id;
}): Promise<string[] | null> {
  const saved = await d.rotations.read();
  // From the commit on, the change ends first: its words are the kept ones.
  if (!saved?.newWords || saved.step === "commit" || saved.step === "switch")
    return null;
  if (saved.pocketId !== null && saved.pocketId !== d.pocketId) return null;
  return isNoted(saved, await d.vault.read(d.pocketId)) ? null : saved.newWords;
}

/** The words to show: a waiting change's, else those kept here. */
export async function shownWords(d: {
  rotations: Pick<RotationStore, "read">;
  vault: Pick<PhraseVault, "read">;
  pocketId: Id;
}): Promise<KeptPhrase | null> {
  const waiting = await waitingWords(d);
  if (waiting) return { words: waiting, noted: false };
  return d.vault.read(d.pocketId);
}

/** _C’est noté_ (or the kit printed) for the words shown: a waiting change goes on with them. */
export async function noteShownWords(d: {
  rotations: Pick<RotationStore, "read">;
  vault: Pick<PhraseVault, "read" | "keep" | "markNoted">;
  pocketId: Id;
}): Promise<void> {
  const waiting = await waitingWords(d);
  if (waiting) await d.vault.keep(d.pocketId, waiting, { noted: true });
  else await d.vault.markNoted(d.pocketId);
}
