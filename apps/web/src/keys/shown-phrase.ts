"use client";
// The words of the pages that show them (/phrase, /phrase/new, the kit).
import type { Id } from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useOptionalStoreSelect } from "@/local";
import { readHere, usePhrase } from "./use-phrase";
import { type KeptPhrase, phraseVault } from "./vault";

/** The words to show, if any. */
const readKept = async (pocketId: Id): Promise<KeptPhrase | null> => {
  const here = await readHere(pocketId);
  return here?.words.length ? here : null;
};

/** The words waiting to replace the kept ones (`next`), else the kept ones. */
const readNext = async (pocketId: Id): Promise<KeptPhrase | null> => {
  const next = await phraseVault().next(pocketId);
  return next
    ? {
        words: next.words,
        noted: false,
        next: true,
        ...(next.sent ? { waits: "unsure" } : {}),
      }
    : readKept(pocketId);
};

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
