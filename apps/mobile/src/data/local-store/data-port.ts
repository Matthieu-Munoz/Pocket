// The local store as the auth sees it (`LocalDataPort`, data/auth.ts): what
// a sign-out would lose and how to remove it (design §8.5). The controller
// is resolved on each call, so binding at launch opens nothing.
//
// The old cache (`pocket.db`, old-cache.ts) goes with it: its queue's
// unsent operations count with the store's, and the wipe empties it after
// the store (local-first, Task RMT1). So do the 12 words kept on the phone
// (and a pending change's, which holds the words it replaces), the reminders
// and what was typed in a search: once the budget has gone, never before, so
// a failed wipe keeps the phone as it was. A key rotation left halfway is
// checked before, with the key still here, then dropped or set aside.

import type { LocalDataPort } from "../auth";
import { CleanupAfterWipeError } from "./cleanup-error";
import {
  HOME_LABEL_PREF,
  type LocalController,
  SYNC_STOPPED_PREF,
} from "./controller";

/** The old cache as the sign-out sees it. */
export type OldCachePort = {
  /** Its queue's operations never sent; rejects when it can't be read. */
  unsent(): Promise<number>;
  clear(): Promise<void>;
};

/** What an old queue that can't be read counts as: at least one change. */
const UNREADABLE_OLD_QUEUE = 1;

export function localDataPortOf(
  controller: () => LocalController,
  oldCache?: OldCachePort,
  /** What a sign-out offers or shows first (local-only's plain export; device-safety's backup; the 12 words). */
  files: Pick<
    LocalDataPort,
    | "exportPlain"
    | "saveBackup"
    | "unnotedWords"
    | "wordsWait"
    | "finishWords"
    | "otherDevices"
    | "onMoved"
  > = {},
  /** What goes with the budget outside its store: the words, a saved rotation, the reminders. */
  beside?: {
    /** Before the wipe, while the key is still here; what it returns runs after. */
    prepare(): Promise<() => Promise<void>>;
    forget(): Promise<void>;
  },
  /** This phone's own pair, gone with the session. */
  forgetDevice?: () => Promise<void>,
): LocalDataPort {
  return {
    ...files,
    // The outbox, every aside's that never reached the relay, and the old
    // queue's operations never sent. An old queue that can't be read
    // counts as one: the sign-out asks for SUPPRIMER rather than wipe what
    // it couldn't count (Global Constraints: never dropped silently).
    unsent: async () => {
      const old = oldCache
        ? await oldCache.unsent().catch(() => UNREADABLE_OLD_QUEUE)
        : 0;
      return (await controller().unsentCount()) + old;
    },
    keptAside: async () => {
      const phase = controller().getPhase();
      if (phase.phase !== "ready") return 0;
      const { epoch } = phase.store.meta;
      return phase.store.quarantined().filter((row) => row.epoch < epoch)
        .length;
    },
    leftAside: () => controller().leftAside(),
    push: async () => {
      await controller().sync()?.syncNow();
    },
    mode: async () => {
      // This phone keeps `local` for its Pocket as its data home (the first
      // run's _Seulement sur ce téléphone_, sync turned off with this phone
      // chosen, starting fresh here; local-only): its budget exists nowhere
      // else, so a sign-out offers the backup and asks SUPPRIMER. A phone
      // stopped when sync went off elsewhere keeps `local` too, but only
      // holds an old copy: its unsent changes still ask for SUPPRIMER.
      const c = controller();
      const locked = await c.lockedMode();
      if (locked) return { ...locked, locked: true };
      const syncMode = await c.syncMode();
      const stopped = (await c.pocketPref(SYNC_STOPPED_PREF)) !== null;
      const dataHome = syncMode === "local" && !stopped;
      // Not the home: the sign-out names the phone that keeps the budget.
      const keptOn =
        syncMode === "local" && !dataHome
          ? await c.pocketPref(HOME_LABEL_PREF)
          : null;
      return { syncMode, dataHome, ...(keptOn ? { keptOn } : {}) };
    },
    withWritesPaused: async (work) => {
      const phase = controller().getPhase();
      if (phase.phase === "ready") return phase.store.withWritesPaused(work);
      // Its key can't be read: nothing is open to write to, and the deletion
      // is the way out (`work` asks for SUPPRIMER). Any other failure may pass.
      if (
        phase.phase === "opening" ||
        (phase.phase === "failed" && !(await controller().keyUnread()))
      )
        throw new Error("Store unavailable");
      return work();
    },
    ...(forgetDevice ? { forgetDevice } : {}),
    closeKeys: () => controller().closeKeys(),
    wipe: async () => {
      // No pairing, first run or rotation lands while the budget goes.
      const reopen = controller().closeKeys();
      try {
        const settle = (await beside?.prepare()) ?? (async () => {});
        await controller().wipe();
        // Every cleanup runs, even if opening the legacy database fails.
        const results = await Promise.allSettled([
          oldCache?.clear(),
          settle(),
          beside?.forget(),
        ]);
        const failed = results.find((r) => r.status === "rejected");
        if (failed) throw new CleanupAfterWipeError(failed.reason);
      } finally {
        reopen();
      }
    },
  };
}
