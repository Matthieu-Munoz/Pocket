"use client";

import { useLayoutEffect } from "react";
import { useSelectedLayoutSegments } from "@/lib/route";

const titled = (name: string) => `${name} – Pocket`;
/** The object's title put last over its page's, and that one. */
let own: string | null = null;
let page: string | null = null;

/**
 * Next may write the title of the page `of` anew as it shows a move within it
 * (a double press does), and reads it aloud right after: the object's goes
 * back over it in between, as the same render commits. When Next's own is a
 * moment late, and none is there to read, this one stands in until it comes.
 */
export function TitleKept({ of, path }: { of: string; path: string }) {
  // Rendered again by every move of the router's.
  useSelectedLayoutSegments();
  useLayoutEffect(() => {
    // Add opens over a page, which stays.
    if (window.location.pathname !== path) return;
    const base = titled(of);
    const mine = page === base ? own : null;
    if (document.title === base && mine) document.title = mine;
    if (document.title) return;
    const { head } = document;
    const standIn = document.createElement("title");
    standIn.textContent = mine ?? base;
    head.append(standIn);
    const next = new MutationObserver(() => {
      if (head.getElementsByTagName("title").length < 2) return;
      next.disconnect();
      standIn.remove();
    });
    next.observe(head, { childList: true });
  });
  return null;
}

/**
 * The title of the object the page `of` is about to show, or the page's own: at
 * once, for Next reads the title aloud before the object has rendered. Never
 * over another page's.
 */
export function titleNow(of: string, name: string | null): void {
  const base = titled(of);
  if (document.title !== base && document.title !== own) return;
  own = name === null ? null : titled(name);
  page = base;
  document.title = own ?? base;
}

/**
 * The page's title once the object it shows is read from this browser's store
 * (_Livret A – Pocket_), so the tabs, the history and a screen reader tell two
 * of them apart; the server knows only the page `of` it (_Comptes_). Next writes the
 * page's own title when it likes, after a navigation too: put back over that
 * one only, never over another page's.
 */
export function useObjectTitle(of: string, name: string | null): void {
  useLayoutEffect(() => {
    if (name === null) return;
    const [base, mine] = [titled(of), titled(name)];
    own = mine;
    page = base;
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
      if (own === mine) own = null;
    };
  }, [of, name]);
}
