// The root layout's nudge after a font size change (Phase 7, MK2; the
// timing and the reason in font-scale.ts § FONT_SCALE_RELAYOUT_MS).
import { useEffect, useRef, useState } from "react";
import { useWindowDimensions } from "react-native";
import { FONT_SCALE_RELAYOUT_MS, fontScaleChanged } from "./font-scale";

/**
 * A key that changes after each font size change, for a view of nothing in
 * the root layout: its remount is the commit that re-lays every text out
 * at the new scale, so rows restack in place, an open sheet and a typed
 * amount kept.
 */
export function useFontScaleRelayout(): number {
  const { fontScale } = useWindowDimensions();
  const [nudge, setNudge] = useState(0);
  const last = useRef(fontScale);
  useEffect(() => {
    if (!fontScaleChanged(last.current, fontScale)) return;
    last.current = fontScale;
    const timers = FONT_SCALE_RELAYOUT_MS.map((ms) =>
      setTimeout(() => setNudge((n) => n + 1), ms),
    );
    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [fontScale]);
  return nudge;
}
