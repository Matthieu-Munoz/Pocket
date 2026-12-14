"use client";
// Feeds the Comptes badge (pending-badge.tsx) from the browser's store. Its
// own file: the shell imports the badge, and only the app layout, through
// `LocalStoreSession`, loads the store.
import { useEffect } from "react";
import { useBundle } from "@/local/react";
import { pendingOnStore, showPendingBadge } from "./pending-badge";

/** Publishes the store's pending transfers to the badge; renders nothing. */
export function PendingBadgeFeed() {
  const list = useBundle(pendingOnStore);
  useEffect(() => {
    if (list) showPendingBadge(list);
  }, [list]);
  return null;
}
