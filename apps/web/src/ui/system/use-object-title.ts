"use client";

import { useLayoutEffect } from "react";

const titled = (name: string) => `${name} – Pocket`;
/** The object's title put last over its page's. */
let own: string | null = null;

/**
 * The title of the object a `page` is about to show, or the page's own: at
 * once, for Next reads the title aloud before the object has rendered. Never
 * over another page's.
 */
export function titleNow(page: string, name: string | null): void {
  const base = titled(page);
  if (document.title !== base && document.title !== own) return;
  own = name === null ? null : titled(name);
  document.title = own ?? base;
}

/**
 * The page's title once the object it shows is read from this browser's store
 * (_Livret A – Pocket_), so the tabs, the history and a screen reader tell two
 * of them apart; the server knows only the `page` (_Comptes_). Next writes the
 * page's own title when it likes, after a navigation too: put back over that
 * one only, never over another page's.
 */
export function useObjectTitle(page: string, name: string | null): void {
  useLayoutEffect(() => {
    if (name === null) return;
    const [base, mine] = [titled(page), titled(name)];
    own = mine;
    const put = () => {
      // Not once `titleNow` has said another is coming.
      if (own === mine && document.title === base) document.title = mine;
    };
    put();
    const observer = new MutationObserver(put);
    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => {
      observer.disconnect();
      if (document.title === mine) document.title = base;
    };
  }, [page, name]);
}
