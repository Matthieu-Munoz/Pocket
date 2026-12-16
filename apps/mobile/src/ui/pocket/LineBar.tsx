// A spending line's bar (pocket-components § Line progress): 6dp,
// `surfaceContainerHigh` track, the group accent fill, the plan mark and the
// overspend past it when over, the rollover marker (a 1dp gap and a
// `pencilLine` tick). Over (round 2, item 7, option a): an ink hatch
// (`pocket.over` on `pocket.overTrack`, 2dp every 5dp) on a segment that
// bulges to `size.progressOver`, square at the mark and round at its end
// (a zero plan: all segment, round both ends); the plan mark
// `size.planMark` tall with a `surface` halo so it stays visible on the
// hatch. The geometry is `barGeometry`. Lengths move on the standard spring
// (never past their true value); reduced motion: instant. Decorative for
// TalkBack: the row speaks the values, and the bar exposes them as its
// progress value.
import { PLAN_MARK } from "@pocket/shared";
import { corner, motion, size } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { springFor } from "../motion";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { type BarValues, barGeometry } from "./line-bar";
import { Hatch } from "./Overspend";

const BAR = size.progressBar;
const OVER = size.progressOver;
const MARK_H = size.planMark;
const MARK_W = PLAN_MARK.width;
const HALO = PLAN_MARK.halo;
/** The rollover tick: 2dp × 10dp, centred on its gap. */
const TICK_H = BAR + 4;
const SPRING = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};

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
        {g.rollover !== null ? (
          <View
            style={[
              styles.gap,
              { left: g.rollover, backgroundColor: theme.colors.surface },
            ]}
          />
        ) : null}
      </View>
      {g.stripesFrom !== null ? (
        <View
          style={[
            styles.over,
            g.stripesFrom === 0 ? styles.overWhole : styles.overEnd,
            { left: g.stripesFrom },
          ]}
        >
          <Hatch color={theme.pocket.over} track={theme.pocket.overTrack} />
        </View>
      ) : null}
      {g.rollover !== null ? (
        <View
          style={[
            styles.tick,
            {
              left: g.rollover - MARK_W / 2,
              backgroundColor: theme.pocket.pencilLine,
            },
          ]}
        />
      ) : null}
      {g.mark !== null ? (
        // The mark in ink, its halo the page colour around it.
        <View
          style={[
            styles.mark,
            {
              left: Math.max(0, g.mark - MARK_W / 2) - HALO,
              backgroundColor: theme.colors.onSurface,
              borderColor: theme.colors.surface,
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
  gap: { position: "absolute", top: 0, bottom: 0, width: size.hairline },
  // The overspend bulges past the bar, centred on it.
  over: {
    position: "absolute",
    right: 0,
    top: (MARK_H - OVER) / 2,
    height: OVER,
    overflow: "hidden",
  },
  // Square at the plan mark, round at its end.
  overEnd: {
    borderTopRightRadius: corner.full,
    borderBottomRightRadius: corner.full,
  },
  // A zero plan: everything is over, round both ends.
  overWhole: { borderRadius: corner.full },
  tick: {
    position: "absolute",
    top: (MARK_H - TICK_H) / 2,
    width: MARK_W,
    height: TICK_H,
    borderRadius: corner.full,
  },
  mark: {
    position: "absolute",
    top: -HALO,
    width: MARK_W + 2 * HALO,
    height: MARK_H + 2 * HALO,
    borderWidth: HALO,
    borderRadius: corner.full,
  },
});
