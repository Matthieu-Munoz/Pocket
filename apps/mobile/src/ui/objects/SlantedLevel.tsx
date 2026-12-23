// A level (pocket-objects § Spending bar, § Level card): colour from the
// start edge, as wide as what is left, its end cut at a slant like a
// highlighter lifted; full or nearly, it is square, and a little is a nub. The drawing is as wide as its track
// and slides, so it shortens on the UI thread without passing its new length
// (`home.bar.record-spending-against-a-line`). Its parent clips it.
import { corner, motion, size } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { springFor, timingFor } from "../motion";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";

/** From here a level reads as full. */
const flushAt = 0.97;

// Money never overshoots: the standard scheme, clamped (M12).
const SHORTEN = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};
const PLAN = timingFor(motion.budget.plan);

/**
 * How far the drawing sits from its place: 0 is a full, square level (D16.3).
 * Anything left is at least a nub twice the bar's corner wide at its foot; a
 * level within its slant of the end, or at 97 %, is flush with the track's
 * own rounded end, no slant and no rim of track.
 */
export function levelOffset(
  level: number,
  width: number,
  slant: number,
  radius: number = corner.small,
  cut = false,
) {
  const at = Math.min(1, Math.max(0, level));
  const hidden = -(width + slant);
  if (at <= 0) return hidden;
  // A split's part, not a level: its end stays cut, whole (Plan's pocket).
  if (cut) return at * width + hidden;
  const top = Math.max(at * width, 2 * radius + slant);
  if (at >= flushAt || top >= width - slant) return 0;
  return top + hidden;
}

export function SlantedLevel({
  level,
  color,
  slant = size.barSlant,
  faded = false,
  radius = corner.small,
  cut = false,
  plan = false,
}: {
  /** 0 to 1. */
  level: number;
  color: string;
  slant?: number;
  /** Half strength: a month to come. */
  faded?: boolean;
  /** The track's corner: a nub is twice as wide. */
  radius?: number;
  /** A split's part: whole, its end is still at a slant. */
  cut?: boolean;
  /** The pocket's big level: 450 ms, with Plan's split (M12). */
  plan?: boolean;
}) {
  const { colors, highContrast } = useTheme();
  const reduced = useReducedMotion();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const { width, height } = box;
  const to = levelOffset(level, width, slant, radius, cut);
  const x = useSharedValue<number | null>(null);
  useEffect(() => {
    if (width === 0) return;
    // Still on arrival: only a level that changes moves.
    x.value =
      reduced || x.get() === null
        ? to
        : plan
          ? withTiming(to, PLAN)
          : withSpring(to, SHORTEN);
  }, [to, width, reduced, x, plan]);
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value ?? 0 }],
    opacity: x.value === null ? 0 : 1,
  }));
  const end = width + slant;
  // A hairline past the track above and below, so no rim of track shows
  // under the fill where the parent's clip meets it (FH-03).
  const tall = height + 2 * size.hairline;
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
        <Animated.View
          style={[
            { width: end + 1, height: tall, marginTop: -size.hairline },
            slide,
          ]}
        >
          <Svg width={end + 1} height={tall}>
            <Path
              d={`M0 0H${end}L${width} ${tall}H0Z`}
              fill={color}
              fillOpacity={faded ? 0.5 : 1}
            />
            {highContrast ? (
              <Path
                d={`M${end - 1} 0L${width - 1} ${tall}`}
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
