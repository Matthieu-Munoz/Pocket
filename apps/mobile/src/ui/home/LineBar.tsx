// A spending line's bar (pocket-components § Line progress): 6dp,
// `surfaceContainerHigh` track, the group accent fill, the plan mark and
// `pocket.over` stripes on `pocket.overTrack` past it when over, the
// rollover marker (a 1dp gap and a `pencilLine` tick). The geometry is
// `barGeometry`. Lengths move on the standard spring (never past their true
// value); reduced motion: instant. Decorative for TalkBack: the row speaks
// the values, and the bar exposes them as its progress value.
import { corner, motion, size } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Defs, Line, Pattern, Rect } from "react-native-svg";
import { springFor } from "../motion";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { type BarValues, barGeometry } from "./visuals";

const BAR = size.progressBar;
const MARK_W = 2;
const MARK_H = BAR + 4;
const SPRING = springFor(motion.standard.spatialDefault);

export function LineBar({
  values,
  accent,
  spokenValue,
}: {
  values: BarValues;
  /** The line's group accent. */
  accent: string;
  /** _22 euros sur 35_: the progress value TalkBack reads with the row. */
  spokenValue?: string;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const g = barGeometry(values, width);
  const fill = useSharedValue(0);
  useEffect(() => {
    fill.value = reduced ? g.fill : withSpring(g.fill, SPRING);
  }, [g.fill, reduced, fill]);
  const fillStyle = useAnimatedStyle(() => ({ width: fill.value }));
  const onLayout = (e: LayoutChangeEvent) =>
    setWidth(Math.round(e.nativeEvent.layout.width));

  const stripes = g.stripesFrom !== null ? width - g.stripesFrom : 0;
  return (
    <View
      onLayout={onLayout}
      accessible={false}
      accessibilityRole="progressbar"
      accessibilityValue={spokenValue ? { text: spokenValue } : undefined}
      importantForAccessibility="no-hide-descendants"
      style={styles.root}
    >
      <View
        style={[
          styles.track,
          { backgroundColor: theme.colors.surfaceContainerHigh },
        ]}
      >
        <Animated.View
          style={[styles.fill, { backgroundColor: accent }, fillStyle]}
        />
        {g.stripesFrom !== null && stripes > 0 ? (
          <View style={[styles.stripes, { left: g.stripesFrom }]}>
            <Svg width={stripes} height={BAR}>
              <Defs>
                <Pattern
                  id="over"
                  patternUnits="userSpaceOnUse"
                  width={4}
                  height={4}
                  patternTransform="rotate(45)"
                >
                  <Rect width={4} height={4} fill={theme.pocket.overTrack} />
                  <Line
                    x1={0}
                    y1={0}
                    x2={0}
                    y2={4}
                    stroke={theme.pocket.over}
                    strokeWidth={1.5}
                  />
                </Pattern>
              </Defs>
              <Rect width={stripes} height={BAR} fill="url(#over)" />
            </Svg>
          </View>
        ) : null}
        {g.rollover !== null ? (
          <View
            style={[
              styles.gap,
              { left: g.rollover, backgroundColor: theme.colors.surface },
            ]}
          />
        ) : null}
      </View>
      {g.rollover !== null ? (
        <View
          style={[
            styles.mark,
            {
              left: g.rollover - MARK_W / 2,
              backgroundColor: theme.pocket.pencilLine,
            },
          ]}
        />
      ) : null}
      {g.mark !== null ? (
        <View
          style={[
            styles.mark,
            {
              left: Math.max(0, g.mark - MARK_W / 2),
              backgroundColor: theme.colors.onSurface,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: MARK_H, justifyContent: "center" },
  track: {
    height: BAR,
    borderRadius: corner.full,
    overflow: "hidden",
  },
  fill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: corner.full,
  },
  stripes: { position: "absolute", top: 0, bottom: 0, right: 0 },
  gap: { position: "absolute", top: 0, bottom: 0, width: 1 },
  mark: {
    position: "absolute",
    top: 0,
    width: MARK_W,
    height: MARK_H,
    borderRadius: corner.full,
  },
});
