// The look of a picked cell (an icon, a colour): laid over the cell at rest,
// it fades in on a pick and out on another, on `effectsFast` (06-motion §
// Touch reactions). Opacity only, so reduced motion keeps it. Drawn picked,
// it is there at once; a cell never picked draws nothing.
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

export function PickFill({
  picked,
  style,
  children,
}: {
  picked: boolean;
  style: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const [drawn, setDrawn] = useState(picked);
  if (picked && !drawn) setDrawn(true);
  const opacity = useSharedValue(picked ? 1 : 0);
  const shown = useRef(picked);
  useEffect(() => {
    if (shown.current === picked) return;
    shown.current = picked;
    opacity.value = withSpring(picked ? 1 : 0, FADE);
  }, [picked, opacity]);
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
