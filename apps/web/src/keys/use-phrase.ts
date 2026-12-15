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
 * `undefined` while reading, null when this browser holds no words. Read
 * when the screen opens, when the words change and when the page comes
 * back to the tab. Words changed on another device (Y5) are forgotten by
 * the check the screen mounts (`useWordsCheck`), which tells every reader
 * (`phraseChanged`): they read them again then.
 */
export function usePhrase(pocketId: Id | null): KeptPhrase | null | undefined {
  const [kept, setKept] = useState<KeptPhrase | null | undefined>(undefined);
  const read = useCallback(() => {
    if (!pocketId) return;
    phraseVault()
      .read(pocketId)
      .then(setKept, () => setKept(null));
  }, [pocketId]);
  useEffect(() => {
    read();
    return onReturn(document, read);
  }, [read]);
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
