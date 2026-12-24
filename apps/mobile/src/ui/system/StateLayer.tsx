// The state layer (06-motion § Touch reactions): the content's colour over
// the face, 10 % while it is pressed or focused, fading on `effectsFast`.
// Opacity only, so reduced motion keeps it. The last child of the face it
// covers, with its corners.
//
// Its animated style comes with the first press. Reanimated writes every
// view that has one again at each icon a screen draws (its pending updates,
// during a draw): on a month of 200 operations, what each row has at rest is
// seconds of a frozen screen. So the parts of a row (`FoldView`, `CrossFade`)
// are plain views until they move.
//
//   <StateLayer color={look.content} pressed={pressed} radius={corner.full} />
import { motion } from "@pocket/tokens";
import { useEffect, useRef, useState } from "react";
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
  const [used, setUsed] = useState(level > 0);
  if (level > 0 && !used) setUsed(true);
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
        styles.clear,
        used ? fading : null,
      ]}
    />
  );
}

const styles = StyleSheet.create({ clear: { opacity: 0 } });
