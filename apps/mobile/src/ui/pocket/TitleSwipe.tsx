// The highlighter swipe under a title's first word, or its first two when
// the first is a lone letter (_À venir_) (rebrand spec § Surligneur):
// top-level screens only, like a student marking a heading. It
// draws in left to right once when the screen arrives, never again for
// changes the person didn't cause; under reduced motion it is simply there.
import { corner, motion } from "@pocket/tokens";
import { useEffect } from "react";
import { StyleSheet, Text, type TextStyle, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { springFor } from "../motion";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { splitTitle } from "./highlight";

const DRAW_SPRING = springFor(motion.standard.spatialDefault);

export type TitleSwipeProps = {
  title: string;
  /** The title's type role as a text style (its line height sizes the swipe). */
  textStyle: TextStyle & { lineHeight: number };
  color: string;
  /** Draw in on mount (screen arrival). Default true. */
  drawIn?: boolean;
  /** A screen title: one heading for TalkBack. */
  header?: boolean;
};

export function TitleSwipe({
  title,
  textStyle,
  color,
  drawIn = true,
  header = false,
}: TitleSwipeProps) {
  const { pocket } = useTheme();
  const reducedMotion = useReducedMotion();
  const [first, rest] = splitTitle(title);
  const grow = useSharedValue(drawIn ? 0 : 1);
  useEffect(() => {
    grow.value = reducedMotion ? 1 : withSpring(1, DRAW_SPRING);
  }, [grow, reducedMotion]);
  const swipe = useAnimatedStyle(() => ({
    transform: [{ scaleX: grow.value }, { rotate: "-1.5deg" }],
  }));
  const band = Math.round(textStyle.lineHeight * 0.45);
  return (
    <View
      style={styles.row}
      accessible={header}
      accessibilityRole={header ? "header" : undefined}
    >
      <View>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.swipe,
            {
              height: band,
              bottom: Math.round(textStyle.lineHeight * 0.1),
              backgroundColor: pocket.highlight,
            },
            swipe,
          ]}
        />
        <Text numberOfLines={1} style={[textStyle, { color }]}>
          {first}
        </Text>
      </View>
      {rest ? (
        <Text numberOfLines={1} style={[textStyle, styles.rest, { color }]}>
          {rest}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "baseline" },
  // Slightly irregular corners, a little overhang: drawn by hand.
  swipe: {
    position: "absolute",
    left: -3,
    right: -4,
    transformOrigin: "left",
    borderTopLeftRadius: corner.extraSmall / 2,
    borderTopRightRadius: corner.extraSmall,
    borderBottomLeftRadius: corner.extraSmall,
    borderBottomRightRadius: corner.extraSmall / 2,
  },
  rest: { flexShrink: 1 },
});
