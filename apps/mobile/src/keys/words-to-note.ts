// Home's first slip (home.md § What waits; recovery-phrase.md §
// When): _Note tes 12 mots_, while sync is on, until the
// words are noted (_C’est noté_, or the kit printed). Pure.
import type { RelaySyncState } from "@/data/local-store/sync-runner";

export function wordsToNote(s: {
  /** The words kept on this phone; undefined while read, null when none. */
  kept: { noted: boolean; doubted?: boolean } | null | undefined;
  syncState: RelaySyncState;
}): boolean {
  // To check first (Réglages): noting words that may open nothing is no help.
  if (!s.kept || s.kept.noted || s.kept.doubted) return false;
  return s.syncState !== "local";
}
