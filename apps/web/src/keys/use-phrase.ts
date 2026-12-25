"use client";
// This browser's 12 words for the screens, re-read when they change (noted,
// changed, made by a rotation), in this tab or another of the browser (a
// tab that read the vault before another kept the words reads it again).
import type { Id } from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useOptionalStoreSelect } from "@/local";
import { useLocalPocketId } from "@/local/react";
import { wordsWait } from "./rotation-key";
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

const readKept = (pocketId: Id) => phraseVault().read(pocketId);

/** The words waiting to replace the kept ones (`next`), else the kept ones. */
const readNext = async (pocketId: Id): Promise<KeptPhrase | null> => {
  const next = await phraseVault().next(pocketId);
  return next
    ? { words: next.words, noted: false, next: true }
    : readKept(pocketId);
};

/**
 * `undefined` while reading, null when this browser holds no words. Read
 * when the screen opens, when the words change and when the page comes
 * back to the tab. Words changed on another device (Y5) are forgotten by
 * the check the screen mounts (`useWordsCheck`), which tells every reader
 * (`phraseChanged`): they read them again then.
 */
export function usePhrase(
  pocketId: Id | null,
  read = readKept,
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

/**
 * Whether the words this browser made open the budget and nobody has said
 * they noted them: they go with its copy, so signing out and deleting ask
 * first. Not those of a change of key that waits for them (`wordsWait`): the
 * older ones still open it. `undefined` while reading.
 */
export function useUnnotedWords(): boolean | undefined {
  const pocketId = useLocalPocketId();
  const kept = usePhrase(pocketId);
  if (!pocketId || kept === null) return false;
  if (kept === undefined) return undefined;
  return !kept.noted && !kept.doubted && !wordsWait(pocketId);
}

/**
 * Whether this browser surely holds no words: none read, then none read
 * again once its store is open. A new Pocket's first page reads the vault
 * before its words are made, but keeps them before its store opens
 * (`startNewPocketOnce`, then `unlock`), so it is never sure too early.
 */
export async function holdsNoWords({
  kept,
  ready,
  read,
}: {
  kept: KeptPhrase | null | undefined;
  ready: boolean;
  read: () => Promise<KeptPhrase | null>;
}): Promise<boolean> {
  if (kept !== null || !ready) return false;
  return read().then(
    (now) => now === null,
    () => false,
  );
}

/**
 * The words for the pages that show them (/phrase, the kit): without any on this browser there is nothing to show, so the page
 * gives way to Réglages (G-1; no row leads here then).
 */
export function usePhraseOrLeave(
  pocketId: Id | null,
  /** The new words' page. */
  fresh = false,
): KeptPhrase | null | undefined {
  const words = fresh ? readNext : readKept;
  const kept = usePhrase(pocketId, words);
  const ready = useOptionalStoreSelect((s) => s?.phase === "ready") ?? false;
  const router = useRouter();
  useEffect(() => {
    if (!pocketId) return;
    let live = true;
    holdsNoWords({
      kept,
      ready,
      read: () => words(pocketId),
    }).then((none) => {
      if (live && none) router.replace("/settings");
    });
    return () => {
      live = false;
    };
  }, [kept, ready, pocketId, router, words]);
  return kept;
}
