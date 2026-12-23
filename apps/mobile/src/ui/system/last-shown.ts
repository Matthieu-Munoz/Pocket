// Content on its way out stays as it was (motion round, M5): the caller
// already renders the next state (the error is gone, the amount is new),
// while what leaves keeps its last drawing until its exit ends.
import { type ReactNode, useRef } from "react";

/** `node` while `live`, then the last one it was. */
export function useLastShown(node: ReactNode, live: boolean): ReactNode {
  const last = useRef(node);
  if (live) last.current = node;
  return last.current;
}
