// A figure that counts to its new value (06-motion § Money figures): over
// `budget.plan`, slowing down, from the figure it shows, each step a whole
// cent. Only for `cause`: what the person did (a save, a filter), told by
// giving another one. Any other change, and all of them under reduced
// motion, lands at once. Before the paint, so a figure that also fades in is
// the new one from the start.
//
//   const shown = useCount(total, query);
//
// A JS loop, not a shared value: the figure is a `Text` with two sizes that
// shrinks to its line, which only a render can set. TalkBack doesn't follow
// the steps: name the figure, or what holds it, with the value it ends at.
import { motion } from "@pocket/tokens";
import { useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "./useReducedMotion";

export function useCount<T extends number>(
  to: T,
  cause: unknown,
  plays = true,
): T {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(to);
  const painted = useRef(to);
  const last = useRef(cause);
  // Read as a change comes: a count goes on once its moment is over.
  const may = useRef(plays);
  may.current = plays && !reduced;
  useLayoutEffect(() => {
    const counts = may.current && last.current !== cause;
    last.current = cause;
    if (!counts || painted.current === to) {
      painted.current = to;
      setShown(to);
      return;
    }
    const from = painted.current;
    const start = performance.now();
    let frame = requestAnimationFrame(function step() {
      const t = Math.min(1, (performance.now() - start) / motion.budget.plan);
      painted.current = Math.round(
        from + (to - from) * (1 - (1 - t) ** 3),
      ) as T;
      setShown(painted.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [to, cause]);
  return reduced ? to : shown;
}
