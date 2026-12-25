// A sign-out's question while it is open: what it counts can move under it (a
// change sent or written, new words that end up in place). It is planned
// again each time, so what the person reads is what would go.
import { useEffect, useRef } from "react";
import {
  localDataPort,
  replanned,
  type SignOutPlan,
  sameStakes,
} from "@/data/auth";

/** `shown`: the open question's plan, or null; `read`: the same, now. */
export function useLivePlan(
  shown: SignOutPlan | null,
  read: () => Promise<SignOutPlan>,
  show: (plan: SignOutPlan) => void,
): void {
  const now = useRef({ shown, read, show });
  useEffect(() => {
    now.current = { shown, read, show };
  });
  const open = shown !== null;
  useEffect(() => {
    if (!open) return;
    let live = true;
    let reading = false;
    let again = false;
    const look = async () => {
      again = true;
      if (reading) return;
      reading = true;
      while (again && live) {
        again = false;
        // Not readable now: the sign-out reads it again before anything goes.
        const latest = await now.current.read().catch(() => null);
        const { shown: before, show: say } = now.current;
        if (live && latest && before && !sameStakes(before, latest))
          say(replanned(latest, before));
      }
      reading = false;
    };
    const stop = localDataPort().onMoved?.(() => void look());
    void look();
    return () => {
      live = false;
      stop?.();
    };
  }, [open]);
}
