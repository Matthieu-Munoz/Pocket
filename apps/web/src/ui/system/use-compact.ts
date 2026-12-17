"use client";
import { useCallback, useSyncExternalStore } from "react";

// Below `medium` (600px, 04-layout): the dock's width.
const COMPACT = "not all and (min-width: 37.5rem)";

/** Both layouts start from the single column during hydration. */
export function useMedia(query: string) {
  const subscribe = useCallback(
    (changed: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", changed);
      return () => list.removeEventListener("change", changed);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * Whether the window is at compact width, for what CSS can't leave out: a
 * menu's item its arrow keys would still walk. False on the server and for
 * the first render.
 */
export function useCompact(): boolean {
  return useMedia(COMPACT);
}
