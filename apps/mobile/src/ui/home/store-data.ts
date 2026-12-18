// The screens' data from the local store (local-first, Task RMT1): the
// hooks over `localDataOf` (local-data.ts) and the shared views.
import type { IsoDate, LocalState } from "@pocket/shared";
import { useCallback } from "react";
import { type LocalPhase, useBundle, useLocalPhase } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { localDataOf } from "./local-data";

export { localDataOf } from "./local-data";

/** One build per state change and day, shared by every screen mounted. */
let memo: { version: number; today: IsoDate; data: LocalData } | null = null;

/**
 * The phone's `LocalData` for this state and day, built once per change to
 * the state and shared (the screens, the reminders).
 */
export function cachedLocalData(state: LocalState, today: IsoDate): LocalData {
  const version = localController().getStateVersion();
  if (memo && memo.version === version && memo.today === today) {
    return memo.data;
  }
  const data = localDataOf(state, today, new Date().toISOString());
  memo = { version, today, data };
  return data;
}

/** What `useLocalData` answered: the data, still opening, or why it can't open. */
export type StoreSnapshot = {
  data: LocalData | null;
  /**
   * The store is opening (or waits for its key). Never for ever: with no key
   * or the key gone, the keys redirect (keys/launch-hook.ts) sends the phone
   * to the first run or the restore, wherever it opened.
   */
  loading: boolean;
  /** The store couldn't open. */
  error: Error | null;
};

const OPEN_FAILED = new Error("the local store failed to open");

export function snapshotOf(
  phase: LocalPhase,
  data: LocalData | null,
): StoreSnapshot {
  if (phase.phase === "failed") {
    return { data: null, loading: false, error: OPEN_FAILED };
  }
  return { data, loading: data === null, error: null };
}

/** The screens' data from the local store, rebuilt after every change. */
export function useStoreData(): StoreSnapshot {
  const today = deviceToday();
  const phase = useLocalPhase();
  const build = useCallback(
    (state: LocalState) => cachedLocalData(state, today),
    [today],
  );
  return snapshotOf(phase, useBundle(build));
}

/** A shared view over the store and whether the store failed to open. */
export type StoreRead<T> = { data: T | null; failed: boolean };

/**
 * A shared view (`homeBundle`, `closeBundle`…) over the store, with today's
 * date, and the store's phase: `data` null until the store is open, `failed`
 * when it can't (a screen root hands both to `StoreGate`, audit RA-02). The
 * builder must be stable (module level or memoized): it runs again after
 * every change.
 */
export function useTodayStore<T>(
  build: (state: LocalState, today: IsoDate) => T,
): StoreRead<T> {
  const today = deviceToday();
  const phase = useLocalPhase();
  const bound = useCallback(
    (state: LocalState) => build(state, today),
    [build, today],
  );
  const data = useBundle(bound);
  return { data, failed: data === null && phase.phase === "failed" };
}

/** `useTodayStore`'s view alone, for a part inside a gated screen. */
export function useTodayBundle<T>(
  build: (state: LocalState, today: IsoDate) => T,
): T | null {
  return useTodayStore(build).data;
}
