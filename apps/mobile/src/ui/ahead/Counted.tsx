// A figure that counts from its painted value to a new one after the
// person's own change (`motion.budget.plan`), and cross-fades on any other: a
// sync, or reduced motion. One layout for each cent painted, so for one
// headline figure, not for a list.
//
//   <Counted cents={forecast} counts={ownChangeNow()}>
//     {(shown) => <PocketFigure cents={shown} … />}
//   </Counted>
//
// The control that holds it says the final amount: what counts is only seen.
import type { Cents } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { CrossFade } from "../system/CrossFade";
import { useReducedMotion } from "../system/useReducedMotion";

/** What to paint on the way to `cents`; `counts` is read when it changes. */
function useCount(cents: Cents, counts: boolean): Cents {
  const [shown, setShown] = useState(cents);
  const painted = useRef(cents);
  const moves = useRef(counts);
  moves.current = counts;
  // Before the paint: a figure that fades in is the new one from the start.
  useLayoutEffect(() => {
    const from = painted.current;
    if (from === cents) return;
    if (!moves.current) {
      painted.current = cents;
      setShown(cents);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / motion.budget.plan);
      painted.current = Math.round(cents + (from - cents) * (1 - t) ** 3);
      setShown(painted.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [cents]);
  return shown;
}

export function Counted({
  cents,
  counts,
  scope = "",
  style,
  children,
}: {
  cents: Cents;
  /** Whether a change drawn now is the person's own. */
  counts: boolean;
  /** What the figure is of: another month's takes its place at once. */
  scope?: string | number;
  style?: StyleProp<ViewStyle>;
  children: (shown: Cents) => ReactNode;
}) {
  const reduced = useReducedMotion();
  const moves = counts && !reduced;
  const shown = useCount(cents, moves);
  // A count is another `scope` of the fade: the two never play together.
  const [{ value, runs }, set] = useState({ value: cents, runs: 0 });
  if (value !== cents) set({ value: cents, runs: moves ? runs + 1 : runs });
  return (
    <CrossFade value={cents} scope={`${scope} ${runs}`} quiet style={style}>
      {children(shown)}
    </CrossFade>
  );
}

/** Whether `token` (a choice made on the screen) is new in this render. */
export function useJustChanged(token: string): boolean {
  const seen = useRef(token);
  const changed = seen.current !== token;
  useEffect(() => {
    seen.current = token;
  }, [token]);
  return changed;
}
