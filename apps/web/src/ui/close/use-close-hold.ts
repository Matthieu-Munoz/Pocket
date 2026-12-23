import { useRef, useState } from "react";
import { closeHold } from "./close-view";

/**
 * The month a write here keeps on the page while its slip falls, or its
 * dialog leaves (`closeHold`), else `now`. What is held is the latest month
 * when the hold starts, never the one of the render that was pressed: the
 * close waits for a sync first, which may bring other amounts. `now` null:
 * nothing to hold any more.
 */
export function useCloseHold<T>(now: T | null) {
  const [held, setHeld] = useState<T | null>(null);
  const latest = useRef(now);
  latest.current = now;
  return {
    shown: now && (held ?? now),
    hold: (on: boolean, reduced: boolean) =>
      setHeld(closeHold(on, () => latest.current, reduced)),
  };
}
