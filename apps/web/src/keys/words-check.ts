"use client";
// The words this browser keeps, checked against the Pocket's envelope when
// Réglages › Synchronisation opens and each time the page comes back
// (`checkWords`, Y5; its code comes then): words changed on another device stop
// showing _Notés_. `usePhrase` readers read them again on its
// `phraseChanged`. Réglages › Synchronisation mounts `useWordsCheck`.
import type { Id } from "@pocket/shared";
import { useEffect } from "react";
import { envelopeDeps } from "./gate";

type HeldDataKey = { dataKey: Uint8Array; epoch: number } | null;

type Page = {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
};

/**
 * Runs `check` now and each time the page becomes visible again, one at a
 * time; its failures are quiet (offline: the next return checks again).
 * Returns the stop.
 */
export function watchWordsCheck(
  check: () => Promise<unknown>,
  page: Page,
): () => void {
  let running = false;
  const run = () => {
    if (running || page.visibilityState !== "visible") return;
    running = true;
    check()
      .catch(() => {})
      .finally(() => {
        running = false;
      });
  };
  run();
  page.addEventListener("visibilitychange", run);
  return () => page.removeEventListener("visibilitychange", run);
}

/** Checks this browser's kept words while the screen shows (Réglages). */
export function useWordsCheck(
  pocketId: Id | null,
  dataKey: () => Promise<HeldDataKey>,
  say: (message: string) => void,
): void {
  useEffect(() => {
    if (!pocketId) return;
    return watchWordsCheck(async () => {
      const { checkWords } = await import("./new-words");
      const d = { ...envelopeDeps(), keys: { recall: dataKey } };
      const said = await checkWords(d, pocketId);
      if (said) say(said);
    }, document);
  }, [pocketId, dataKey, say]);
}
