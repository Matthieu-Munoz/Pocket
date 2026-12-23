// Activité's list in motion: a month's days or the search's results, in a
// scroll view that pins its day headers.
//
// - `useMovingRows`: `RowMotion`'s rows themselves. A scroll view pins only
//   its own children, so the list can't sit in a component of its own.
// - `useListFade`: another filter or search is another list, not a change of
//   this one (`RowMotion`'s `scope`). The rows go under the page's colour and
//   the new ones come from under it, while the pocket above stays and counts.
//   One view fades, however long the lists are. Reduced motion keeps it.
import { motion } from "@pocket/tokens";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { EXIT, fadeFor, timedFadeFor } from "../motion";
import { RowMotion } from "../system/RowMotion";
import { useTheme } from "../theme";

/** The rows of `RowMotion`, which draws nothing else, for a parent that must hold them. */
const useRowMotion = RowMotion;

/** A day's (`h-`) or a month's (`m-`) header, by its key in `pushDays`. */
const HEADER = /^\.\$[hm]-/;

/** The list's rows, those on their way out included, and which are headers. */
export function useMovingRows(
  scope: string,
  items: readonly ReactElement[],
): { rows: ReactElement[]; headers: number[] } {
  const rows = useRowMotion({ scope, children: items });
  const headers = rows.flatMap((row, i) =>
    HEADER.test(String(row.key).slice(scope.length + 1)) ? [i] : [],
  );
  return { rows, headers };
}

const IN = fadeFor(motion.expressive.effectsDefault);
/** The old list's half of `exit`, as a deleted row's fade. */
const HALF = {
  duration: EXIT.duration / 2,
  easing: motion.web.exit.easing,
};
const OUT = timedFadeFor(HALF);

type List = { scope: string; items: readonly ReactElement[] };

/** The list to draw now, and what goes just before its rows. */
export function useListFade(next: List): List & { cover: ReactElement } {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const [scope, setScope] = useState(next.scope);
  const live = scope === next.scope;
  // The list on its way out stays as it was.
  const last = useRef(next);
  if (live) last.current = next;
  const opacity = useSharedValue(0);
  const covered = useRef(false);
  useEffect(() => {
    if (live) {
      if (!covered.current) return;
      covered.current = false;
      opacity.value = withSpring(0, IN);
      return;
    }
    covered.current = true;
    opacity.value = withTiming(1, OUT);
    const timer = setTimeout(() => setScope(next.scope), HALF.duration);
    return () => clearTimeout(timer);
  }, [live, next.scope, opacity]);
  const fading = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return {
    ...last.current,
    cover: (
      <View key="cover" style={styles.cover}>
        <Animated.View
          // The old rows take no touch.
          pointerEvents={live ? "none" : "auto"}
          style={[
            styles.sheet,
            { height, backgroundColor: colors.surface },
            fading,
          ]}
        />
      </View>
    ),
  };
}

const styles = StyleSheet.create({
  // Over the headers a scroll view pins (their own zIndex is 10).
  cover: { height: 0, zIndex: 11 },
  sheet: { position: "absolute", top: 0, left: 0, right: 0 },
});
