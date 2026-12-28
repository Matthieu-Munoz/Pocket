// Gesture 2 (`setup.tour.colour-a-planned-line`): four planned lines to
// colour in, across or with a tap. The colour's end is under the finger; let
// go past a third it finishes alone, before it goes back.
import {
  TOUR_COPY as C,
  formatMoney,
  TOUR_LINES,
  TOUR_SPENDING,
  TOUR_STROKE,
  type TourLine,
  type TourLineKey,
} from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { KeepsEdges } from "../../../modules/pocket-edges";
import { EXIT, springFor } from "../motion";
import { Dashes } from "../objects/Dashes";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { TourLineRow } from "./TourLine";
import { ratioAt } from "./tour-logic";

/** A finger that moved less than this across hasn't started drawing. */
const slop = 6;
/** Further than this up or down first, it scrolls. */
const scrolls = 8;
/** How far up a line goes as it leaves. */
const lifts = -space["1half"];

const ARRIVE = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};
const COLOUR = {
  ...springFor(motion.standard.spatialSlow),
  overshootClamping: true,
};

/** A line's colour under the finger, 0 to 1. */
export type Stroke = { line: TourLineKey; ratio: number };

export function PlanLines({
  planned,
  leaving,
  onStroke,
  onRelease,
}: {
  planned: readonly TourLineKey[];
  /** The next gesture is coming: what can't be spent on goes up. */
  leaving: boolean;
  /** The figure goes down with the finger. */
  onStroke: (stroke: Stroke) => void;
  /** Let go: `full`, the line is planned. */
  onRelease: (line: TourLineKey, full: boolean) => void;
}) {
  const reduced = useReducedMotion();
  // From one gesture to the next: they arrive under the pocket.
  const come = useSharedValue(reduced ? 1 : 0);
  useLayoutEffect(() => {
    if (!reduced) come.value = withSpring(1, ARRIVE);
  }, [reduced, come]);
  const arriving = useAnimatedStyle(() => ({
    opacity: come.value,
    transform: [{ translateY: motion.offset.arrive * (1 - come.value) }],
  }));
  return (
    <Animated.View style={arriving}>
      <KeepsEdges style={styles.lines}>
        {TOUR_LINES.map((line) => (
          <Leaving
            key={line.key}
            gone={leaving && !TOUR_SPENDING.includes(line.key)}
          >
            <PlanLine
              line={line}
              full={planned.includes(line.key)}
              onStroke={onStroke}
              onRelease={onRelease}
            />
          </Leaving>
        ))}
      </KeepsEdges>
    </Animated.View>
  );
}

/** Before a line leaves upwards (`setup.tour.go-to-another-gesture`). */
function Leaving({ gone, children }: { gone: boolean; children: ReactNode }) {
  const away = useSharedValue(0);
  useLayoutEffect(() => {
    away.value = gone ? withTiming(1, EXIT) : 0;
  }, [gone, away]);
  const going = useAnimatedStyle(() => ({
    opacity: 1 - away.value,
    transform: [{ translateY: lifts * away.value }],
  }));
  return <Animated.View style={going}>{children}</Animated.View>;
}

function PlanLine({
  line,
  full,
  onStroke,
  onRelease,
}: {
  line: TourLine;
  full: boolean;
  onStroke: (stroke: Stroke) => void;
  onRelease: (line: TourLineKey, full: boolean) => void;
}) {
  const { pocket, group } = useTheme();
  const reduced = useReducedMotion();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const { width, height } = box;
  /** The drawing is as wide as the line and its slant, and slides. */
  const hidden = -(width + size.barSlant);
  const at = useSharedValue(hidden);
  const laid = useRef(0);
  useLayoutEffect(() => {
    if (width === 0) return;
    const to = full ? 0 : hidden;
    // First laid out, or again at another width: where it is, still.
    at.value = laid.current !== width || reduced ? to : withSpring(to, COLOUR);
    laid.current = width;
  }, [full, width, hidden, reduced, at]);
  const { key } = line;
  const pan = usePanGesture({
    testID: `plan-${key}`,
    enabled: !full,
    activeOffsetX: [-slop, slop],
    failOffsetY: [-scrolls, scrolls],
    onUpdate: (e) => {
      "worklet";
      const ratio = ratioAt(e.x, width);
      at.value = hidden + ratio * width;
      scheduleOnRN(onStroke, { line: key, ratio });
    },
    onDeactivate: (e) => {
      "worklet";
      const fills = !e.canceled && ratioAt(e.x, width) > TOUR_STROKE;
      // Filled, it goes on from here once the line is planned.
      if (!fills) at.value = reduced ? hidden : withSpring(hidden, COLOUR);
      scheduleOnRN(onRelease, key, fills);
    },
  });
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: at.value }],
  }));
  const end = width + size.barSlant;
  return (
    <GestureDetector gesture={pan}>
      <View
        testID={`plan-${key}`}
        onLayout={(e) => {
          const next = e.nativeEvent.layout;
          if (next.width !== width || next.height !== height)
            setBox({ width: next.width, height: next.height });
        }}
      >
        <RingPressable
          ring={{ radius: corner.small }}
          layer={false}
          accessibilityRole="button"
          accessibilityLabel={full ? C.planned(line) : C.planLine(line)}
          disabled={full}
          onPress={() => onRelease(key, true)}
        >
          <TourLineRow
            line={line}
            end={formatMoney(line.planned)}
            pencil={!full}
          >
            {full ? null : (
              <Dashes color={pocket.pencilLine} radius={corner.small} />
            )}
            {width > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[StyleSheet.absoluteFill, slide]}
              >
                <Svg width={end} height={height}>
                  <Path
                    d={`M0 0H${end}L${width} ${height}H0Z`}
                    fill={group(line.color).fill}
                  />
                </Svg>
              </Animated.View>
            ) : null}
          </TourLineRow>
        </RingPressable>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  lines: { gap: size.spendingBarGap },
});
