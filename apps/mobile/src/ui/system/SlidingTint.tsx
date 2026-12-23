// The fill under the chosen one of several (motion round, M11): it slides to
// the next choice on `spatialFast`, as the dock's pill, instead of going out
// here and in there. It sits in the group's own outline, which clips it, so
// it is round at the group's ends and square between two choices. Reduced
// motion has none: the choices cross-fade their own fill (`rect` null).
//
//   const { rect, onBox } = useChosenBox(value);
//   <SlidingTint rect={rect} at={value} color={…} style={outline} />
//   <Choice onLayout={onBox(option.value)} filled={rect === null} />
import { motion } from "@pocket/tokens";
import { useLayoutEffect, useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  type StyleProp,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { springFor } from "../motion";
import { useReducedMotion } from "./useReducedMotion";

const SLIDE = springFor(motion.expressive.spatialFast);

type Rect = { x: number; y: number; width: number; height: number };

/** Where the chosen one is; null until laid out, and with reduced motion. */
export function useChosenBox(value: string) {
  const reduced = useReducedMotion();
  const [boxes, setBoxes] = useState<Record<string, Rect>>({});
  const onBox = (of: string) => (e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    setBoxes((all) => {
      const was = all[of];
      return was &&
        was.x === x &&
        was.y === y &&
        was.width === width &&
        was.height === height
        ? all
        : { ...all, [of]: { x, y, width, height } };
    });
  };
  return { rect: reduced ? null : (boxes[value] ?? null), onBox };
}

export function SlidingTint({
  rect,
  at,
  color,
  inset = 0,
  style,
}: {
  rect: Rect | null;
  /** The chosen one: only another one slides, a new layout is followed. */
  at: string;
  color: string;
  /** What a choice's box has over and under its face. */
  inset?: number;
  /** The group's outline: its corners, and its colour at rest. */
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          top: inset,
          bottom: inset,
          left: 0,
          right: 0,
          overflow: "hidden",
        },
        style,
      ]}
    >
      {rect ? (
        <Tint
          at={at}
          color={color}
          x={rect.x}
          y={rect.y}
          width={rect.width}
          height={rect.height - 2 * inset}
        />
      ) : null}
    </View>
  );
}

function Tint({
  at,
  color,
  x,
  y,
  width,
  height,
}: Rect & { at: string; color: string }) {
  const left = useSharedValue(x);
  const top = useSharedValue(y);
  const wide = useSharedValue(width);
  const tall = useSharedValue(height);
  const was = useRef(at);
  useLayoutEffect(() => {
    const slides = was.current !== at;
    was.current = at;
    const go = (to: number) => (slides ? withSpring(to, SLIDE) : to);
    left.value = go(x);
    top.value = go(y);
    wide.value = go(width);
    tall.value = go(height);
  }, [at, x, y, width, height, left, top, wide, tall]);
  const placed = useAnimatedStyle(() => ({
    width: wide.value,
    height: tall.value,
    transform: [{ translateX: left.value }, { translateY: top.value }],
  }));
  return (
    <Animated.View
      testID="sliding-tint"
      style={[
        { position: "absolute", top: 0, left: 0, backgroundColor: color },
        placed,
      ]}
    />
  );
}
