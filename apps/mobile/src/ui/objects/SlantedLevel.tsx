// A level (pocket-objects § Spending bar, § Level card): colour from the
// start edge, as wide as what is left, its end cut at a slant like a
// highlighter lifted; full, it is square. The drawing is as wide as its track
// and slides, so it shortens on the UI thread without passing its new length
// (`home.bar.record-spending-against-a-line`). Its parent clips it.
import { motion, size } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { springFor } from "../motion";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";

const SHORTEN = {
  ...springFor(motion.expressive.spatialDefault),
  overshootClamping: true,
};

/** How far the drawing sits from its place: 0 is a full, square level. */
export function levelOffset(
  level: number,
  width: number,
  slant: number,
  cut = false,
) {
  const at = Math.min(1, Math.max(0, level));
  return at >= 1 && !cut ? 0 : at * width - (width + slant);
}

export function SlantedLevel({
  level,
  color,
  slant = size.barSlant,
  faded = false,
  cut = false,
  plan = false,
}: {
  /** 0 to 1. */
  level: number;
  color: string;
  slant?: number;
  /** Half strength: a month to come. */
  faded?: boolean;
  /** Full, its end is still at a slant (a card's thin level). */
  cut?: boolean;
  plan?: boolean;
}) {
  const { colors, highContrast } = useTheme();
  const reduced = useReducedMotion();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const { width, height } = box;
  const to = levelOffset(level, width, slant, cut);
  const x = useSharedValue<number | null>(null);
  useEffect(() => {
    if (width === 0) return;
    // Still on arrival: only a level that changes moves.
    x.value =
      reduced || x.get() === null
        ? to
        : plan
          ? withTiming(to, {
              duration: motion.budget.plan,
              easing: Easing.bezier(0.2, 0, 0, 1),
            })
          : withSpring(to, SHORTEN);
  }, [to, width, reduced, x, plan]);
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value ?? 0 }],
    opacity: x.value === null ? 0 : 1,
  }));
  const end = width + slant;
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const next = e.nativeEvent.layout;
        if (next.width !== width || next.height !== height)
          setBox({ width: next.width, height: next.height });
      }}
    >
      {/* Nothing left is a level too: it slides to its edge and stays there. */}
      {width > 0 ? (
        <Animated.View style={[{ width: end + 1, height }, slide]}>
          <Svg width={end + 1} height={height}>
            <Path
              d={`M0 0H${end}L${width} ${height}H0Z`}
              fill={color}
              fillOpacity={faded ? 0.5 : 1}
            />
            {highContrast ? (
              <Path
                d={`M${end - 1} 0L${width - 1} ${height}`}
                stroke={colors.onSurface}
                strokeWidth={size.fieldBorderFocus}
              />
            ) : null}
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}
