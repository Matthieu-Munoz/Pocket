// What this phone remembers of the tour and the discovery slips (onboarding
// design § Data): one record beside Home's tips, never synced. Read once,
// then held in memory: a phone that refuses to store it keeps it for as long
// as the app runs.
import {
  DISCOVERY_STORAGE_KEY,
  type DiscoveryRecord,
  parseDiscovery,
  TIPS,
} from "@pocket/shared";
import Storage from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";

/** Home's own list (`use-slips.ts`), which keeps it by name. */
const TIPS_KEY = "pocket.tips.seen";

let held: DiscoveryRecord | null = null;
const followers = new Set<() => void>();

function stored(): string | null {
  try {
    return Storage.getItemSync(DISCOVERY_STORAGE_KEY);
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
  held ??= parseDiscovery(stored());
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
  for (const tell of followers) tell();
}

export function followDiscovery(tell: () => void): () => void {
  followers.add(tell);
  return () => {
    followers.delete(tell);
  };
}

/** The record, followed. */
export const useDiscovery = (): DiscoveryRecord =>
  useSyncExternalStore(followDiscovery, readDiscovery);

/** The end of the tour: Home's tips would say again what it has shown. */
export const seeTips = (): void => store(TIPS_KEY, TIPS.join(","));
