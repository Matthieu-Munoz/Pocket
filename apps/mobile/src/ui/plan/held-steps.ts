// − and + held down (`accounts.pot.hold-to-step`, as Comptes' amount): after
// the long press, one step at each beat until the finger lifts, the touch is
// taken away or there is nowhere left to go.
import { useCallback, useEffect, useRef } from "react";
import { haptic } from "../system/haptics";

/** Between two steps: a rate of input, not a movement. */
export const STEP_EVERY_MS = 150;

export function useHeldSteps(step: () => void, can: boolean) {
  const beat = useRef<ReturnType<typeof setInterval> | null>(null);
  // Each beat goes on from the amount the one before left.
  const latest = useRef(step);
  latest.current = step;
  const stop = useCallback(() => {
    if (beat.current) clearInterval(beat.current);
    beat.current = null;
  }, []);
  useEffect(() => {
    if (!can) stop();
  }, [can, stop]);
  useEffect(() => stop, [stop]);
  const start = () => {
    stop();
    const next = () => {
      haptic("segmentTick");
      latest.current();
    };
    next();
    beat.current = setInterval(next, STEP_EVERY_MS);
  };
  return { start, stop };
}
