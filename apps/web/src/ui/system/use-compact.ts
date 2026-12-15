"use client";
import { useSyncExternalStore } from "react";

// Below `medium` (600px, 04-layout): the dock's width.
const COMPACT = "not all and (min-width: 37.5rem)";

const subscribe = (changed: () => void) => {
  const query = window.matchMedia(COMPACT);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

/**
 * Whether the window is at compact width, for what CSS can't leave out: a
 * menu's item its arrow keys would still walk. False on the server and for
 * the first render.
 */
export function useCompact(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(COMPACT).matches,
    () => false,
  );
}
