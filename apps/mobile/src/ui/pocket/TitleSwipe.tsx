// The highlighter swipe under a title's first word, or its first two when
// the first is a lone letter (_À venir_) (02-color § The highlighter):
// top-level screens only, like a student marking a heading. It draws in left
// to right once when the screen arrives (`effects.slow`), as a clip growing
// from its start edge so its hand-drawn corners never stretch; never again
// for changes the person didn't cause; under reduced motion it is simply
// there.
import { corner, space } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, Text, type TextStyle, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { springFor } from "../motion";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { SWIPE_DRAW, splitTitle, swipeReveal } from "./highlight";

const DRAW_SPRING = springFor(SWIPE_DRAW);
/** The band's overhang past the word: a little at the start, more at the end. */
const OVERHANG = { start: 3, end: 4 };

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
  const [wordWidth, setWordWidth] = useState(0);
  const grow = useSharedValue(drawIn ? 0 : 1);
  // Starts once the word is measured, so the clip knows the band's width.
  const measured = wordWidth > 0;
  useEffect(() => {
    if (!measured) return;
    grow.value = reducedMotion ? 1 : withSpring(1, DRAW_SPRING);
  }, [grow, reducedMotion, measured]);
  const bandWidth = wordWidth + OVERHANG.start + OVERHANG.end;
  const clip = useAnimatedStyle(() => ({
    width: swipeReveal(grow.value, bandWidth),
  }));
  const band = Math.round(textStyle.lineHeight * 0.45);
  return (
    <View
      style={styles.row}
      accessible={header}
      accessibilityRole={header ? "header" : undefined}
    >
      <View onLayout={(e) => setWordWidth(e.nativeEvent.layout.width)}>
        {measured ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.clip,
              {
                // Room above and below so the tilted band's ends aren't cut.
                height: band + 2 * space.half,
                bottom: Math.round(textStyle.lineHeight * 0.1) - space.half,
              },
              clip,
            ]}
          >
            <View
              style={[
                styles.band,
                {
                  width: bandWidth,
                  height: band,
                  backgroundColor: pocket.highlight,
                },
              ]}
            />
          </Animated.View>
        ) : null}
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
  clip: {
    position: "absolute",
    left: -OVERHANG.start,
    overflow: "hidden",
  },
  // Slightly irregular corners and a slight tilt: drawn by hand.
  band: {
    position: "absolute",
    top: space.half,
    left: 0,
    transform: [{ rotate: "-1.5deg" }],
    borderTopLeftRadius: corner.extraSmall / 2,
    borderTopRightRadius: corner.extraSmall,
    borderBottomLeftRadius: corner.extraSmall,
    borderBottomRightRadius: corner.extraSmall / 2,
  },
  rest: { flexShrink: 1 },
});
