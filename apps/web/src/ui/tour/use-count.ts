import type { Cents } from "@pocket/shared";
import { useLayoutEffect, useRef, useState } from "react";
import { clockValue } from "@/ui/system/motion-clock";
import { reducedMotion } from "@/ui/system/web-motion";

/**
 * The pocket's figure on its way to `value`, to the euro until it is there.
 * `held`: a finger drives it, so it is `value` at once. A new `scope` (the
 * next gesture, or the one before) ends the count: `value` shows at once,
 * unless it `drains` from what the last one was going to.
 */
export function useCount(
  value: Cents,
  { held, scope, drains }: { held: boolean; scope: unknown; drains: boolean },
): Cents {
  const [shown, setShown] = useState(value);
  const painted = useRef(value);
  const was = useRef({ value, scope });
  useLayoutEffect(() => {
    const anew = was.current.scope !== scope;
    if (anew) painted.current = drains ? was.current.value : value;
    was.current = { value, scope };
    const from = painted.current;
    const paint = (at: Cents) => {
      painted.current = at;
      setShown(at);
    };
    if (from === value || held || reducedMotion()) return paint(value);
    const duration = clockValue("--budget-plan") || 1;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const q = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = 1 - (1 - q) ** 3;
      paint(
        q < 1 ? Math.round((from + (value - from) * eased) / 100) * 100 : value,
      );
      if (q < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, held, scope, drains]);
  return shown;
}
