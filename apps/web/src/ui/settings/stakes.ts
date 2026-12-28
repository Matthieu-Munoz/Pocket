"use client";
// What signing out or deleting takes from this browser, as its question says
// it: what the person confirmed is what happens. Read again at the press; when
// it isn't what was shown any more, nothing goes and the question is asked
// anew, SUPPRIMER typed or not. The field empties whenever the text above it
// changes. Told by the last reading until the page's own count moves, so a
// count that lags never holds a sign-out back.
import type { Id } from "@pocket/shared";
import { useState } from "react";
import { readWordsAsk, type WordsAsk } from "@/keys/use-phrase";
import { StakesMovedError } from "@/local/leave";
import { asideInBrowser, outboxRevision, unsentInBrowser } from "@/local/wipe";
import { deleteConfirmed } from "./account-dialogs-copy";

export type Stakes = {
  /** Changes no relay has, the rows kept aside included; undefined where the question isn't about them. */
  unsent?: number;
  /** Of those, the rows kept aside; undefined where the question doesn't tell them apart. */
  aside?: number;
  words: WordsAsk | false;
};

export const asksToType = ({ unsent = 0, words }: Stakes): boolean =>
  unsent > 0 || words !== false;

/** Whether `now` is still what was `shown`, in all it told. */
export const sameStakes = (shown: Stakes, now: Stakes): boolean =>
  shown.words === now.words &&
  (shown.unsent === undefined || shown.unsent === now.unsent) &&
  (shown.aside === undefined || shown.aside === now.aside);

/** `asked`: the question as the page counts it; `open`: it is on screen. */
export function useStakes(asked: Stakes, open: boolean, pocketId: Id | null) {
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<Stakes | null>(null);
  const page = `${asked.unsent} ${asked.aside} ${asked.words}`;
  const [was, setWas] = useState({ page, open });
  // In the same render: neither an older reading nor a word typed under
  // another text is ever shown.
  if (was.page !== page || was.open !== open) {
    setWas({ page, open });
    setFound(null);
    if (open) setTyped("");
  }
  const shown = found ?? asked;
  return {
    shown,
    typed,
    setTyped,
    ready: !asksToType(shown) || deleteConfirmed(typed),
    /**
     * The last edit this confirmation covers, once what would go is still
     * what was shown; else `StakesMovedError`, the question told anew.
     */
    agree: async (): Promise<number> => {
      if (!pocketId) return 0;
      const counts = shown.unsent !== undefined;
      // First: an edit made after it isn't covered.
      const through = counts ? await outboxRevision(pocketId) : 0;
      const now: Stakes = {
        ...(counts && {
          unsent: await unsentInBrowser(pocketId),
          ...(shown.aside !== undefined && {
            aside: await asideInBrowser(pocketId),
          }),
        }),
        words: await readWordsAsk(pocketId),
      };
      if (
        sameStakes(shown, now) &&
        (!asksToType(now) || deleteConfirmed(typed))
      )
        return through;
      setFound(now);
      setTyped("");
      throw new StakesMovedError();
    },
  };
}
