// Home's first banner (home.md § Banners, priority 1; recovery-phrase.md §
// When): _Note tes 12 mots de récupération_, while sync is on, until the
// words are noted (_C’est noté_, or the kit printed). Pure.
import type { RelaySyncState } from "@/data/local-store/sync-runner";

export function phraseBannerShows(s: {
  /** The words kept on this phone; undefined while read, null when none. */
  kept: { noted: boolean } | null | undefined;
  syncState: RelaySyncState;
}): boolean {
  if (!s.kept || s.kept.noted) return false;
  return s.syncState !== "local";
}
