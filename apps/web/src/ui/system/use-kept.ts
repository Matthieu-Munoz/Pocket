"use client";
import {
  type RefObject,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
} from "react";
import { settled } from "./web-motion";

/**
 * What a surface shows until it has left (06-motion § Containers): while
 * `open`, `now`; from its closing to the end of its exit, what it showed
 * last, unchanged, the element of `ref` inert; then `now` again. An owner
 * may empty its content, or its title, in the same render that closes it.
 *
 * `fresh`: opened again before it has left, it first draws what it holds
 * closed, unseen, so a form inside starts again as it does after a whole
 * exit. Without it, it comes back from where it is.
 */
export function useKept<T>(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  now: T,
  fresh = false,
): { shown: T; open: boolean; leaving: boolean } {
  const phase = useRef<"closed" | "open" | "leaving">("closed");
  const held = useRef({ open: now, closed: now });
  const [, again] = useReducer((n: number) => n + 1, 0);
  const reset = open && fresh && phase.current === "leaving";
  const leaving = !open && phase.current !== "closed";

  useLayoutEffect(() => {
    if (reset) {
      phase.current = "closed";
      again();
    } else if (open) {
      phase.current = "open";
      held.current.open = now;
    } else if (leaving) {
      phase.current = "leaving";
      held.current.closed = now;
    }
  });

  // After the dialog's own cleanup has closed it: the focus is back first.
  useEffect(() => {
    const el = ref.current;
    if (!leaving) return;
    let live = true;
    if (el) el.inert = true;
    (el ? settled(el) : Promise.resolve()).then(() => {
      if (!live) return;
      phase.current = "closed";
      again();
    });
    return () => {
      live = false;
      if (el) el.inert = false;
    };
  }, [leaving, ref]);

  return {
    shown: leaving ? held.current.open : reset ? held.current.closed : now,
    open: open && !reset,
    leaving,
  };
}
