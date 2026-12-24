"use client";
// The words this browser keeps, checked against the Pocket's envelope when
// Réglages › Synchronisation opens and each time the page comes back
// (`checkWordsChangedElsewhere`, Y5): words changed on another device stop
// showing _Notés_. `usePhrase` readers read them again on its
// `phraseChanged`. Réglages › Synchronisation mounts `useWordsCheck`.
import type { Id } from "@pocket/shared";
import { useEffect } from "react";
import { checkWordsChangedElsewhere } from "./envelope";
import { envelopeDeps } from "./gate";
import { wordsWait } from "./rotation-key";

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
export function useWordsCheck(pocketId: Id | null): void {
  useEffect(() => {
    if (!pocketId) return;
    return watchWordsCheck(
      // A change of key's new words open nothing until they are noted.
      async () =>
        wordsWait(pocketId) ||
        checkWordsChangedElsewhere(envelopeDeps(), pocketId),
      document,
    );
  }, [pocketId]);
}
