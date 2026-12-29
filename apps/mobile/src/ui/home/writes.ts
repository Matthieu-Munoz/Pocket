// The phone's writes and automatic entries, bound to its local store
// (store-writes.ts, automatic.ts). Screens import `writes`; the root layout
// starts `startAutomatic` once.
import { refreshLocal } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import { deviceToday } from "@/data/today";
import { nextDayTimer, watchAutomatic } from "./automatic";
import { createWrites } from "./store-writes";

const openStore = () => {
  const phase = localController().getPhase();
  return phase.phase === "ready" ? phase.store : null;
};

export const writes = createWrites({
  store: openStore,
  status: () => localController().getSyncStatus(),
  refresh: refreshLocal,
  today: () => deviceToday(),
  now: () => Date.now(),
});

let stopAutomatic: (() => void) | null = null;

/** Logs the automatic entries due, now, after each pull, at each new day and when setup ends (once per launch). */
export function startAutomatic(): void {
  if (stopAutomatic) return;
  const c = localController();
  stopAutomatic = watchAutomatic(
    {
      ready: () => openStore() !== null,
      syncing: () => c.getSyncStatus().state === "sending",
      lastSyncedAt: () => c.getSyncStatus().lastSyncedAt,
      receivedPlanVersion: () => openStore()?.receivedPlanVersion ?? 0,
      setupDone: () =>
        (openStore()?.state.all("settings")[0]?.setupDoneAt ?? null) !== null,
      subscribe: c.subscribe,
    },
    () => deviceToday(),
    async () => {
      const store = openStore();
      if (!store) return;
      await store.run({ type: "automatic.materialize" });
      // Then the icon move (D16.36): nothing to write once it has run.
      await store.run({ type: "icons.move" });
    },
    nextDayTimer,
  );
}
