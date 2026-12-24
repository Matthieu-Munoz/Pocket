// Another filter or search is another list, not a change of this one
// (`RowMotion`'s `scope`). The new rows come from under the page's colour,
// while what is above the list stays. They are drawn with the filter itself,
// so the old ones stay in view until then: a long list takes a while, and
// covering the old one first would leave the page empty meanwhile. One view
// fades, however long the lists are. Reduced motion keeps it.
//
//   const list = useListFade({ scope, items });
//   [list.cover, ...rows of list.items]
import { motion } from "@pocket/tokens";
import { type ReactElement, useEffect, useState } from "react";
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

/** The list, and what goes just before its rows. */
export function useListFade({ scope, items }: List): List & {
  cover: ReactElement;
} {
  /** Whose list is drawn, and how many there were before it. */
  const [{ of, turn }, setDrawn] = useState({ of: scope, turn: 0 });
  if (of !== scope) setDrawn({ of: scope, turn: turn + 1 });
  return {
    scope,
    items,
    cover: (
      <View key="cover" style={styles.cover}>
        {turn > 0 ? <Sheet key={turn} /> : null}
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

const styles = StyleSheet.create({
  // Over the headers a scroll view pins (their own zIndex is 10).
  cover: { height: 0, zIndex: 11 },
  sheet: { position: "absolute", top: 0, left: 0, right: 0 },
});
