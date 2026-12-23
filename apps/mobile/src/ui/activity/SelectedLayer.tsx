// The look of a choice while it is the chosen one (its fill, its border),
// over the row's own and under its words: it fades in and out on
// `effectsFast` instead of coming and going in one frame (06-motion § Touch
// reactions). Opacity only, so reduced motion keeps it. Drawn chosen, still.
//
//   <SelectedLayer on={selected} style={{ backgroundColor: … }} />
import { motion } from "@pocket/tokens";
import { useEffect, useRef } from "react";
import { type StyleProp, StyleSheet, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { fadeFor } from "../motion";

const FADE = fadeFor(motion.expressive.effectsFast);

export function SelectedLayer({
  on,
  style,
}: {
  on: boolean;
  style: StyleProp<ViewStyle>;
}) {
  const opacity = useSharedValue(on ? 1 : 0);
  const shown = useRef(on);
  useEffect(() => {
    if (shown.current === on) return;
    shown.current = on;
    opacity.value = withSpring(on ? 1 : 0, FADE);
  }, [on, opacity]);
  const fading = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, style, fading]}
    />
  );
}
