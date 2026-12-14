// The local store as the auth sees it (`LocalDataPort`, data/auth.ts): what
// a sign-out would lose and how to remove it (design §8.5). The controller
// is resolved on each call, so binding at launch opens nothing.
import type { LocalDataPort } from "../auth";
import type { LocalController } from "./controller";

export function localDataPortOf(
  controller: () => LocalController,
): LocalDataPort {
  return {
    // The outbox, and every aside's that never reached the relay.
    unsent: () => controller().unsentCount(),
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
    wipe: () => controller().wipe(),
  };
}
