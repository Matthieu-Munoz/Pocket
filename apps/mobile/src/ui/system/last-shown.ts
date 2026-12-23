// Content on its way out stays as it was (motion round, M5): the caller
// already renders the next state (the error is gone, the amount is new),
// while what leaves keeps its last drawing until its exit ends.
import { useRef } from "react";

/** `node` (or the words of one) while `live`, then the last one it was. */
export function useLastShown<T>(node: T, live: boolean): T {
  const last = useRef(node);
  if (live) last.current = node;
  return last.current;
}
