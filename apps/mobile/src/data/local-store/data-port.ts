// The local store as the auth sees it (`LocalDataPort`, data/auth.ts): what
// a sign-out would lose and how to remove it (design §8.5). The controller
// is resolved on each call, so binding at launch opens nothing.
//
// The old cache (`pocket.db`, old-cache.ts) goes with it: its queue's
// unsent operations count with the store's, and the wipe empties it after
// the store (local-first, Task RMT1).
import type { LocalDataPort } from "../auth";
import type { LocalController } from "./controller";

/** The old cache as the sign-out sees it. */
export type OldCachePort = {
  unsent(): Promise<number>;
  clear(): Promise<void>;
};

export function localDataPortOf(
  controller: () => LocalController,
  oldCache?: OldCachePort,
): LocalDataPort {
  return {
    // The outbox, every aside's that never reached the relay, and the old
    // queue's operations never sent.
    unsent: async () => {
      const old = oldCache ? await oldCache.unsent().catch(() => 0) : 0;
      return (await controller().unsentCount()) + old;
    },
    push: async () => {
      await controller().sync()?.syncNow();
    },
    mode: async () => ({
      syncMode: await controller().syncMode(),
      // The store doesn't record which device is the data home yet: the
      // local-only lane (LO1) sets it with the switch to `local`. Until then
      // no phone is the data home, so a sign-out counts only unsent changes.
      dataHome: false,
    }),
    wipe: async () => {
      await controller().wipe();
      await oldCache?.clear();
    },
  };
}
