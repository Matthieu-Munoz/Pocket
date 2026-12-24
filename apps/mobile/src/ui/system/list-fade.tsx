// Another filter or search is another list, not a change of this one
// (`RowMotion`'s `scope`). The old rows stay until the new ones are there:
// a long list takes a while to draw, and covering the old one first would
// leave the page empty meanwhile. The new ones come from under the page's
// colour, while what is above the list stays. One view fades, however long
// the lists are. Reduced motion keeps it.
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
} from "react-native-reanimated";
import { fadeFor } from "../motion";
import { useTheme } from "../theme";

const IN = fadeFor(motion.expressive.effectsDefault);

type List = { scope: string; items: readonly ReactElement[] };

/** The list to draw now, and what goes just before its rows. */
export function useListFade(next: List): List & { cover: ReactElement } {
  /** The list drawn, and how many there were before it. */
  const [{ scope, turn }, setDrawn] = useState({ scope: next.scope, turn: 0 });
  const live = scope === next.scope;
  // The list on its way out stays as it was.
  const last = useRef(next);
  if (live) last.current = next;
  useEffect(() => {
    if (live) return;
    // After this drawing: what is above the list answers the touch first.
    const timer = setTimeout(
      () => setDrawn((d) => ({ scope: next.scope, turn: d.turn + 1 })),
      0,
    );
    return () => clearTimeout(timer);
  }, [live, next.scope]);
  return {
    ...last.current,
    cover: (
      <View key="cover" style={styles.cover}>
        {live ? turn > 0 && <Sheet key={turn} /> : <OldRows />}
      </View>
    ),
  };
}

/** The page's colour over the new rows, from their first drawing on. */
function Sheet() {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withSpring(0, IN);
  }, [opacity]);
  const fading = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      testID="sheet"
      pointerEvents="none"
      style={[
        styles.sheet,
        { height, backgroundColor: colors.surface },
        fading,
      ]}
    />
  );
}

/** Over the old rows, clear: they take no touch any more. */
function OldRows() {
  const { height } = useWindowDimensions();
  return <View testID="old-list" style={[styles.sheet, { height }]} />;
}

const styles = StyleSheet.create({
  // Over the headers a scroll view pins (their own zIndex is 10).
  cover: { height: 0, zIndex: 11 },
  sheet: { position: "absolute", top: 0, left: 0, right: 0 },
});
