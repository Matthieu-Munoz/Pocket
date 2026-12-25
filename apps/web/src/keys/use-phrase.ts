"use client";
// This browser's 12 words for the screens, re-read when they change (noted,
// changed, made by a rotation), in this tab or another of the browser (a
// tab that read the vault before another kept the words reads it again).
import type { Id } from "@pocket/shared";
import { useCallback, useEffect, useState } from "react";
import { useLocalPocketId } from "@/local/react";
import { rotationWords, type WordsPending, wordsWait } from "./rotation-key";
import { type KeptPhrase, phraseVault } from "./vault";

const CHANGED = "pocket:phrase-changed";
/** The channel the browser's tabs hear the change on. */
export const PHRASE_CHANNEL = "pocket-phrase";

/** Tell every reader the words changed, in every tab. */
export function phraseChanged(): void {
  window.dispatchEvent(new Event(CHANGED));
  if (typeof BroadcastChannel === "undefined") return;
  const tabs = new BroadcastChannel(PHRASE_CHANNEL);
  tabs.postMessage("changed");
  tabs.close();
}

/**
 * Runs `run` each time the page comes back to the tab (another app, another
 * tab, a locked screen); returns the way to stop.
 */
export function onReturn(
  doc: Pick<
    Document,
    "visibilityState" | "addEventListener" | "removeEventListener"
  >,
  run: () => void,
): () => void {
  const listener = () => {
    if (doc.visibilityState === "visible") run();
  };
  doc.addEventListener("visibilitychange", listener);
  return () => doc.removeEventListener("visibilitychange", listener);
}

/**
 * The words kept here, and whether new ones noted here wait to be in place.
 * With no words in use known here, only those waiting: an empty list.
 */
export async function readHere(pocketId: Id): Promise<KeptPhrase | null> {
  const kept = await phraseVault().read(pocketId);
  const waits = (await phraseVault().next(pocketId))?.sent
    ? "unsure"
    : ((kept?.noted && rotationWords(pocketId)) ?? undefined);
  return waits ? { words: [], noted: true, ...kept, waits } : kept;
}

/**
 * `undefined` while reading, null when this browser holds no words. Read
 * when the screen opens, when the words change and when the page comes
 * back to the tab. Words changed on another device (Y5) are forgotten by
 * the check the screen mounts (`useWordsCheck`), which tells every reader
 * (`phraseChanged`): they read them again then.
 */
export function usePhrase(
  pocketId: Id | null,
  read = readHere,
): KeptPhrase | null | undefined {
  const [kept, setKept] = useState<KeptPhrase | null | undefined>(undefined);
  const again = useCallback(() => {
    if (!pocketId) return;
    read(pocketId).then(setKept, () => setKept(null));
  }, [pocketId, read]);
  useEffect(() => {
    again();
    return onReturn(document, again);
  }, [again]);
  useEffect(() => {
    window.addEventListener(CHANGED, again);
    const tabs =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel(PHRASE_CHANNEL);
    if (tabs) tabs.onmessage = again;
    return () => {
      window.removeEventListener(CHANGED, again);
      tabs?.close();
    };
  }, [again]);
  return kept;
}

/** Why signing out and deleting ask about the words first. */
export type WordsAsk = "unnoted" | WordsPending;

/**
 * `unnoted`: the words this browser made open the budget and nobody has said
 * they noted them; they go with its copy. Not those of a change of key that
 * waits for them (`wordsWait`): the older ones still open it. Else, new ones
 * were noted and aren't surely in place: which ones to keep. `undefined` while
 * reading, false when there is nothing to ask.
 */
export function useUnnotedWords(): WordsAsk | false | undefined {
  const pocketId = useLocalPocketId();
  const kept = usePhrase(pocketId);
  if (!pocketId) return false;
  return kept === undefined ? undefined : asksOf(pocketId, kept);
}

/** The same, read now. */
export const readWordsAsk = async (pocketId: Id): Promise<WordsAsk | false> =>
  asksOf(pocketId, await readHere(pocketId).catch(() => null));

function asksOf(pocketId: Id, kept: KeptPhrase | null): WordsAsk | false {
  if (!kept) return false;
  if (!kept.noted && !kept.doubted && !wordsWait(pocketId)) return "unnoted";
  return kept.waits ?? false;
}
