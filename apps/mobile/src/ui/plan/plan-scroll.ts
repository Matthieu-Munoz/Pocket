import type { MonthKey } from "@pocket/shared";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import type { ScrollViewInstance } from "react-native";

export type PlanPosition = RefObject<{ month: MonthKey; y: number } | null>;

/** The tab survives switching views. Its Lignes scroll view does not. */
export function usePlanScroll(
  month: MonthKey,
  position: PlanPosition | undefined,
  offset: { get(): number; set(value: number): void } | null,
) {
  const ref = useRef<ScrollViewInstance>(null);
  // Give Android the starting position with the first native view. Waiting
  // for the content-size callback alone flashes the top of the Plan.
  const [initial] = useState(() => {
    const saved = position?.current;
    return saved?.month === month ? { x: 0, y: saved.y } : undefined;
  });
  const pending = useRef(0);
  useLayoutEffect(() => {
    const saved = position?.current;
    pending.current = saved?.month === month ? saved.y : 0;
    // Setting contentOffset need not emit a scroll event. Seed the
    // header and the next Back even if the user never drags this view.
    offset?.set(pending.current);
    if (!pending.current) ref.current?.scrollTo({ y: 0, animated: false });
    // Read before ScreenScrollView clears its shared offset on unmount.
    return () => {
      if (position && offset) position.current = { month, y: offset.get() };
    };
  }, [month, offset, position]);
  const restore = () => {
    if (!pending.current || !ref.current) return;
    ref.current.scrollTo({ y: pending.current, animated: false });
    pending.current = 0;
  };
  return { ref, restore, initial };
}
