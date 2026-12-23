// The look of a choice while it is the chosen one (its fill, its border),
// over the row's own and under its words: it fades in and out on
// `effectsFast` instead of coming and going in one frame (06-motion § Touch
// reactions). Opacity only, so reduced motion keeps it. Drawn chosen, still;
// never chosen, nothing is drawn. It can hold what only the chosen one shows.
//
//   <SelectedLayer on={selected} style={{ backgroundColor: … }} />
import { motion } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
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
  children,
}: {
  on: boolean;
  style: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const [drawn, setDrawn] = useState(on);
  if (on && !drawn) setDrawn(true);
  const opacity = useSharedValue(on ? 1 : 0);
  const shown = useRef(on);
  useEffect(() => {
    if (shown.current === on) return;
    shown.current = on;
    opacity.value = withSpring(on ? 1 : 0, FADE);
  }, [on, opacity]);
  const fading = useAnimatedStyle(() => ({ opacity: opacity.value }));
  if (!drawn) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, style, fading]}
    >
      {children}
    </Animated.View>
  );
}
