import type { MonthKey } from "@pocket/shared";
import { type RefObject, useLayoutEffect, useRef } from "react";
import type { ScrollViewInstance } from "react-native";

export type PlanPosition = RefObject<{ month: MonthKey; y: number } | null>;

/** The tab survives switching views. Its Lignes scroll view does not. */
export function usePlanScroll(
  month: MonthKey,
  position: PlanPosition | undefined,
  offset: { get(): number } | null,
) {
  const ref = useRef<ScrollViewInstance>(null);
  const pending = useRef(0);
  useLayoutEffect(() => {
    const saved = position?.current;
    pending.current = saved?.month === month ? saved.y : 0;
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
  return { ref, restore };
}
