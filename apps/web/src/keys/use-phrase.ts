"use client";
// This browser's 12 words for the screens, re-read when they change (noted,
// changed, made by a rotation).
import type { Id } from "@pocket/shared";
import { useCallback, useEffect, useState } from "react";
import { type KeptPhrase, phraseVault } from "./vault";

const CHANGED = "pocket:phrase-changed";

/** Tell every reader the words changed. */
export function phraseChanged(): void {
  window.dispatchEvent(new Event(CHANGED));
}

/** `undefined` while reading, null when this browser holds no words. */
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
    window.addEventListener(CHANGED, read);
    return () => window.removeEventListener(CHANGED, read);
  }, [read]);
  return kept;
}
