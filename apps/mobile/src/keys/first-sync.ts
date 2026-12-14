// The first sync after a key came by pairing or the 12 words (pairing.md §
// Added: first sync, as the web's FirstSync): _Récupération de tes données…_
// with the pull's progress until the store has pulled to the end once
// (`LocalStore.firstPullDone`, through the sync status's `pulled`: kept
// across a clock correction, unlike the last pull's time). Offline, refused
// or signed out, Home shows and says why.
import type { RelaySyncStatus } from "@/data/local-store";

export function firstSyncShows(status: RelaySyncStatus): boolean {
  if (status.pulled === true) return false;
  return status.state === "sending" || status.state === "idle";
}
