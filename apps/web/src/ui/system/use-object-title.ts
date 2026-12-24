"use client";

import { useLayoutEffect } from "react";

const titled = (name: string) => `${name} – Pocket`;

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
    const [base, own] = [titled(page), titled(name)];
    const put = () => {
      if (document.title === base) document.title = own;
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
      if (document.title === own) document.title = base;
    };
  }, [page, name]);
}
