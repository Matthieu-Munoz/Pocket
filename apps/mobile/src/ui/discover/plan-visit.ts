import { useEffect, useRef } from "react";
import { useBundle } from "@/data/local-store";
import { hasBudget } from "../home/purchase";
import { useScreenShown } from "../system/screen-shown";
import { keepPlanVisit } from "./tried";

/**
 * Counts the visits to Plan's lines, setup done: its discovery slip waits for
 * the second. One visit until another tab is chosen: a line's editor over the
 * lines, or another view of the tab, doesn't make a new one.
 */
export function usePlanVisit(lines: boolean): void {
  const { chosen } = useScreenShown();
  const ready = useBundle(hasBudget) ?? false;
  const counted = useRef(false);
  useEffect(() => {
    if (!chosen) counted.current = false;
    else if (lines && ready && !counted.current) {
      counted.current = true;
      keepPlanVisit();
    }
  }, [chosen, lines, ready]);
}
