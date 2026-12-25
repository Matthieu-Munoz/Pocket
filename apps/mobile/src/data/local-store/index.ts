// The phone's local store for screens (local-first; the LC lanes move the
// screens onto it): the phase (open, first run, restore), the store to run
// commands on, a view built from its state, and the sync status.
import type { LocalState, LocalStore } from "@pocket/shared";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { FirstEnvelope, LocalPhase } from "./controller";
import { localController } from "./device";
import type { RelaySyncStatus } from "./sync-runner";

export type { FirstEnvelope, LocalPhase } from "./controller";
export { setLocalSession } from "./device";
export type { DataKeyEntry } from "./key-store";
export type { RelaySyncState, RelaySyncStatus } from "./sync-runner";

/** `opening`, `ready`, `noKey` (first run), `keyMissing` (restore) or `failed`; opens the store. */
export function useLocalPhase(): LocalPhase {
  const c = localController();
  useEffect(() => {
    void c.open();
  }, [c]);
  return useSyncExternalStore(c.subscribe, c.getPhase, c.getPhase);
}

/** The open store (`store.run(command)` for every write), or null until it is. */
export function useLocalStore(): LocalStore | null {
  const phase = useLocalPhase();
  return phase.phase === "ready" ? phase.store : null;
}

/**
 * A view of the state (`homeBundle`, `planBundle`…), rebuilt after every
 * change to the state; null until the store is open. The builder must be
 * stable (module level or memoized).
 */
export function useBundle<T>(build: (state: LocalState) => T): T | null {
  const c = localController();
  const phase = useLocalPhase();
  // The state is mutated in place, so its change count is what changes; a
  // sync status change leaves it (no rebuild for "envoi…"). It is read
  // inside on purpose: React Compiler keys its cache on what the callback
  // reads, not on the deps array, and a dep that is only listed was
  // dropped, so a mounted screen never saw a write (use-bundle.test.ts).
  const version = useSyncExternalStore(
    c.subscribe,
    c.getStateVersion,
    c.getStateVersion,
  );
  return useMemo(
    () =>
      phase.phase === "ready" && version >= 0 ? build(phase.store.state) : null,
    [phase, build, version],
  );
}

/** The sync through the relay: state, outbox and quarantine counts, the last sync. */
export function useRelaySync(): RelaySyncStatus {
  const c = localController();
  return useSyncExternalStore(c.subscribe, c.getSyncStatus, c.getSyncStatus);
}

/** The open Pocket's first envelope while it isn't on the relay (`pending`, `refused`), else null. */
export function useFirstEnvelope(): FirstEnvelope | null {
  const c = localController();
  return useSyncExternalStore(c.subscribe, c.firstEnvelope, c.firstEnvelope);
}

/** Sync now (a trigger: after a save, _Réessayer_). */
export function syncLocalNow(): Promise<void> {
  return localController().sync()?.syncNow() ?? Promise.resolve();
}

/** _Utiliser cette date_: the relay's day is the right one, this phone's clock wrong. */
export async function takeRelayDate(): Promise<void> {
  const phase = localController().getPhase();
  if (phase.phase !== "ready") return;
  await phase.store.confirmDate();
  await syncLocalNow();
}

/** Pull to refresh: rejects with the `ApiError` when the relay can't be reached. */
export function refreshLocal(): Promise<void> {
  return localController().sync()?.refresh() ?? Promise.resolve();
}

/** Saves a new key (first run, pairing, migration) and opens its store. */
export function startLocalWithKey(
  ...args: Parameters<ReturnType<typeof localController>["startWithKey"]>
): Promise<LocalStore> {
  return localController().startWithKey(...args);
}

/**
 * The store moved to a newer key (a rotation, a handover's `moveToNewKey`):
 * the store goes, the waiting asides stay, sealed again under the new key
 * (`LocalController.switchKey`). Not the sign-out's wipe.
 */
export function switchLocalKey(
  ...args: Parameters<ReturnType<typeof localController>["switchKey"]>
): Promise<LocalStore> {
  return localController().switchKey(...args);
}
