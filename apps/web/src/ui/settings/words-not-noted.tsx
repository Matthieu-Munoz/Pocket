"use client";
import { plural } from "@pocket/shared";
import { useEffect, useState } from "react";
import { NEW_WORDS } from "@/keys/new-words-copy";
import type { WordsAsk } from "@/keys/use-phrase";
import { useLocalPocketId } from "@/local/react";
import { asideInBrowser } from "@/local/wipe";
import { Button } from "@/ui/system/button";
import { ACCOUNT_COPY as C } from "./account-copy";

const ASKS: Record<WordsAsk, string> = {
  unnoted: C.wordsNotNoted,
  unchanged:
    "Tes nouveaux mots n’ont pas remplacé les anciens. Garde les anciens\u00a0: eux seuls ouvrent ton budget.",
  unsure: NEW_WORDS.unsure,
};

/** In a dialog that deletes this browser's copy: the words made here go too and nobody noted them, or which ones to keep. */
export function WordsNotNoted({
  why,
  onShow,
}: {
  why: WordsAsk;
  onShow?: () => void;
}) {
  return (
    <>
      <p className="mt-2">{ASKS[why]}</p>
      {onShow && why === "unnoted" ? (
        <div className="mt-3">
          <Button variant="secondary" onClick={onShow}>
            {C.showWords}
          </Button>
        </div>
      ) : null}
    </>
  );
}

/**
 * The rows only this browser still has, kept aside under an older key
 * (`asideInBrowser`), read as a dialog opens; undefined until then. Unread,
 * none is said: the count at the confirmation still asks.
 */
export function useAside(open: boolean): number | undefined {
  const pocketId = useLocalPocketId();
  const [aside, setAside] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (!open) return;
    let live = true;
    setAside(undefined);
    const read = pocketId ? asideInBrowser(pocketId) : Promise.resolve(0);
    read.then(
      (n) => live && setAside(n),
      () => live && setAside(0),
    );
    return () => {
      live = false;
    };
  }, [open, pocketId]);
  return aside;
}

/** They go with this browser's copy. */
export function AsideGoes({ n }: { n: number }) {
  return n > 0 ? (
    <p className="mt-2">
      {plural(
        n,
        "1 élément gardé de côté n’existe plus qu’ici. Il sera effacé avec le reste.",
        `${n} éléments gardés de côté n’existent plus qu’ici. Ils seront effacés avec le reste.`,
      )}
    </p>
  ) : null;
}
