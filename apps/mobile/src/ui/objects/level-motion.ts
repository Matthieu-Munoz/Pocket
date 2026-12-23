// How a level goes to its new place (06-motion, principles 1 and 2): it
// slides for the person's own change; for any other, and under reduced
// motion, the new level fades in where the old one fades out. At rest on
// arrival, and at once in a track of another size.
import { motion } from "@pocket/tokens";
import { useLayoutEffect, useRef, useState } from "react";
import { useSharedValue, withSpring } from "react-native-reanimated";
import { fadeFor } from "../motion";
import { ownChangeNow } from "../own-change";
import { useReducedMotion } from "../system/useReducedMotion";

const FADE = fadeFor(motion.expressive.effectsDefault);
const FADE_MS = motion.web.effectsDefault.duration;

export function useLevel(
  /** Where the level is drawn; null before its track is laid out. */
  to: number | null,
  {
    track,
    own,
    slide,
  }: {
    /** The track's length: another one is no change of level. */
    track: number;
    /** Whose change it is; `ownChangeNow` by default. */
    own?: boolean;
    /** The way there, on the caller's token. */
    slide: (to: number) => number;
  },
) {
  const reduced = useReducedMotion();
  const painted = useSharedValue(to);
  const shown = useSharedValue(1);
  const last = useRef({ to, track });
  /** The level on its way out, where it was painted. */
  const [old, setOld] = useState<{ at: number; id: number } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new level only
  useLayoutEffect(() => {
    const was = last.current;
    if (to === null || (was.to === to && was.track === track)) return;
    last.current = { to, track };
    if (was.to === null || was.track !== track) {
      painted.value = to;
      return;
    }
    if ((own ?? ownChangeNow()) && !reduced) {
      painted.value = slide(to);
      return;
    }
    const at = painted.get() ?? was.to;
    painted.value = to;
    shown.value = 0;
    shown.value = withSpring(1, FADE);
    setOld((o) => ({ at, id: (o?.id ?? 0) + 1 }));
  }, [to, track]);
  return { painted, shown, old, onGone: () => setOld(null) };
}

/** The old level's opacity; give what it is on `key={old.id}`. */
export function useLevelGone(onGone: () => void) {
  const opacity = useSharedValue(1);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as it leaves
  useLayoutEffect(() => {
    opacity.value = withSpring(0, FADE);
    const timer = setTimeout(onGone, FADE_MS);
    return () => clearTimeout(timer);
  }, []);
  return opacity;
}
