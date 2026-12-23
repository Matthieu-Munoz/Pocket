// The state layer (06-motion § Touch reactions): the content's colour over
// the face, 10 % while it is pressed or focused, fading on `effectsFast`.
// Opacity only, so reduced motion keeps it. The last child of the face it
// covers, with its corners.
//
//   <StateLayer color={look.content} pressed={pressed} radius={corner.full} />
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

export type StateLayerProps = {
  /** The content's colour, opaque. */
  color: string;
  pressed?: boolean;
  focused?: boolean;
  radius?: number;
  /** Corners that aren't all the same. */
  style?: StyleProp<ViewStyle>;
};

export function StateLayer({
  color,
  pressed = false,
  focused = false,
  radius,
  style,
}: StateLayerProps) {
  const level = pressed
    ? motion.stateLayer.pressed
    : focused
      ? motion.stateLayer.focus
      : 0;
  const opacity = useSharedValue(level);
  const shown = useRef(level);
  useEffect(() => {
    if (shown.current === level) return;
    shown.current = level;
    opacity.value = withSpring(level, FADE);
  }, [level, opacity]);
  const fading = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: radius, backgroundColor: color },
        style,
        fading,
      ]}
    />
  );
}
