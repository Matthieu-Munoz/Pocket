// An opacity that follows a choice made here: the months that aren't the one
// read, the slip's colour and the border behind an opened bar (`ahead.pocket.
// read`, `reports.chart.select-a-month`, `ahead.detail.*`). On the effects
// spring of `Unfold`, so a bar's colour and its panel come and go as one.
// Opacity only, so reduced motion keeps it. Still when first drawn.
//
//   <FadeTo opacity={dim ? faded : 1} style={styles.column}>…</FadeTo>
//   <FadeTo layer opacity={open ? 1 : 0} style={{ backgroundColor: … }} />
import { motion } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef } from "react";
import { type StyleProp, StyleSheet, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { fadeFor } from "../motion";

const FADE = fadeFor(motion.standard.effectsDefault);

export function FadeTo({
  opacity: to,
  layer = false,
  style,
  children,
}: {
  opacity: number;
  /** Laid over (or under) the whole of its parent, out of reach. */
  layer?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const opacity = useSharedValue(to);
  const shown = useRef(to);
  useEffect(() => {
    if (shown.current === to) return;
    shown.current = to;
    opacity.value = withSpring(to, FADE);
  }, [opacity, to]);
  const fading = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      pointerEvents={layer ? "none" : undefined}
      style={[layer ? StyleSheet.absoluteFill : null, style, fading]}
    >
      {children}
    </Animated.View>
  );
}
