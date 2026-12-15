"use client";
// Feeds the Comptes badge (pending-badge.tsx) from the browser's store. Its
// own file: the shell imports the badge, and only the app layout renders the
// feed. Not before the store's first complete pull: a half-pulled copy's
// count isn't the Pocket's.
import { useEffect } from "react";
import { useBundle, useStoreSelect } from "@/local/react";
import { firstPullDone } from "@/local/sync";
import { pendingOnStore, showPendingBadge } from "./pending-badge";

/** Publishes the store's pending transfers to the badge; renders nothing. */
export function PendingBadgeFeed() {
  const pulled = useStoreSelect((s) => firstPullDone(s.sync));
  const list = useBundle(pendingOnStore);
  useEffect(() => {
    if (list && pulled) showPendingBadge(list);
  }, [list, pulled]);
  return null;
}
