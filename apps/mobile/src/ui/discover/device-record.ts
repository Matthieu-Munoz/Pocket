// What this phone remembers of the tour and the discovery slips (onboarding
// design § Data): one record beside Home's tips, never synced. Read once,
// then held in memory: a phone that refuses to store it keeps it for as long
// as the app runs.
import {
  DISCOVERY_STORAGE_KEY,
  type DiscoveryRecord,
  parseDiscovery,
  TIPS,
  type Tip,
} from "@pocket/shared";
import Storage from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";

/** Home's tips seen here, for good: their names, with commas. */
export const TIPS_KEY = "pocket.tips.seen";

let held: DiscoveryRecord | null = null;
let heldTips: readonly Tip[] | null = null;
const followers = new Set<() => void>();
const tell = () => {
  for (const follower of followers) follower();
};

function stored(key: string): string | null {
  try {
    return Storage.getItemSync(key);
  } catch {
    return null;
  }
}

function store(key: string, text: string): void {
  try {
    Storage.setItemSync(key, text);
  } catch {
    // Only the next launch forgets it.
  }
}

/** The record as it is now: the same object until it changes. */
export function readDiscovery(): DiscoveryRecord {
  held ??= parseDiscovery(stored(DISCOVERY_STORAGE_KEY));
  return held;
}

/** `step`: one of the shared `discovery…` functions; nothing is written when it changes nothing. */
export function changeDiscovery(
  step: (record: DiscoveryRecord) => DiscoveryRecord,
): void {
  const now = readDiscovery();
  const next = step(now);
  if (next === now) return;
  held = next;
  store(DISCOVERY_STORAGE_KEY, JSON.stringify(next));
  tell();
}

export function followDiscovery(follower: () => void): () => void {
  followers.add(follower);
  return () => {
    followers.delete(follower);
  };
}

/** What is stored is read again, as at a new launch (tests). */
export function forgetHeld(): void {
  held = null;
  heldTips = null;
}

/** The record, followed. */
export const useDiscovery = (): DiscoveryRecord =>
  useSyncExternalStore(followDiscovery, readDiscovery);

/** Home's tips seen here: the same list until one more is. */
export function tipsSeen(): readonly Tip[] {
  if (heldTips === null) {
    const kept = stored(TIPS_KEY)?.split(",") ?? [];
    heldTips = TIPS.filter((tip) => kept.includes(tip));
  }
  return heldTips;
}

/** _Compris_ on one of them; the tour's end, on all of them. */
export function seeTips(tips: readonly Tip[] = TIPS): void {
  const seen = tipsSeen();
  if (tips.every((tip) => seen.includes(tip))) return;
  heldTips = TIPS.filter((tip) => seen.includes(tip) || tips.includes(tip));
  store(TIPS_KEY, heldTips.join(","));
  tell();
}

/** The tips seen, followed: read in the tour, they leave Home at once. */
export const useTipsSeen = (): readonly Tip[] =>
  useSyncExternalStore(followDiscovery, tipsSeen);
