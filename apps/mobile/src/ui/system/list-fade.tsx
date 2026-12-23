// Another filter or search is another list, not a change of this one
// (`RowMotion`'s `scope`). The rows go under the page's colour and the new
// ones come from under it, while what is above the list stays. One view
// fades, however long the lists are. Reduced motion keeps it.
//
//   const list = useListFade({ scope, items });
//   [list.cover, ...rows of list.items]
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
import { useTheme } from "../theme";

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
