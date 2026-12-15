"use client";
// This browser's 12 words for the screens, re-read when they change (noted,
// changed, made by a rotation), in this tab or another of the browser (a
// tab that read the vault before another kept the words reads it again).
import type { Id } from "@pocket/shared";
import { useCallback, useEffect, useState } from "react";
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
 * The words as the vault holds them once `check` ran (the keys logic's
 * check against the Pocket's envelope, which forgets words another device's
 * change made old; Y5). A check that fails (offline) leaves the words as
 * they are: they are read anyway.
 */
export async function rereadWords(deps: {
  check: () => Promise<void>;
  read: () => Promise<KeptPhrase | null>;
}): Promise<KeptPhrase | null> {
  await deps.check().catch(() => {});
  return deps.read();
}

/**
 * `undefined` while reading, null when this browser holds no words. Read
 * when the screen opens, when the words change and when the page comes
 * back to the tab; `check` (optional) runs first on opening and on return,
 * so words changed on another device stop showing (Y5).
 */
export function usePhrase(
  pocketId: Id | null,
  check?: (pocketId: Id) => Promise<void>,
): KeptPhrase | null | undefined {
  const [kept, setKept] = useState<KeptPhrase | null | undefined>(undefined);
  const read = useCallback(() => {
    if (!pocketId) return;
    phraseVault()
      .read(pocketId)
      .then(setKept, () => setKept(null));
  }, [pocketId]);
  const recheck = useCallback(() => {
    if (!pocketId) return;
    rereadWords({
      check: () => (check ? check(pocketId) : Promise.resolve()),
      read: () => phraseVault().read(pocketId),
    }).then(setKept, () => setKept(null));
  }, [pocketId, check]);
  useEffect(() => {
    recheck();
    return onReturn(document, recheck);
  }, [recheck]);
  useEffect(() => {
    window.addEventListener(CHANGED, read);
    const tabs =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel(PHRASE_CHANNEL);
    if (tabs) tabs.onmessage = read;
    return () => {
      window.removeEventListener(CHANGED, read);
      tabs?.close();
    };
  }, [read]);
  return kept;
}
