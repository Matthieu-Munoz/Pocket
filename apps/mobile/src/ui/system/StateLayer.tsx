// The state layer (06-motion § Touch reactions): the content's colour over
// the face, 10 % while it is pressed or focused, fading on `effectsFast`.
// Opacity only, so reduced motion keeps it. The last child of the face it
// covers, with its corners.
//
// It comes with the first press. Reanimated writes every view that has an
// animated style again at each icon a screen draws (its pending updates,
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
  pressed = false,
  focused = false,
  ...face
}: StateLayerProps) {
  const level = pressed
    ? motion.stateLayer.pressed
    : focused
      ? motion.stateLayer.focus
      : 0;
  const [first] = useState(level);
  const [used, setUsed] = useState(level > 0);
  if (level > 0 && !used) setUsed(true);
  return used ? <Layer {...face} level={level} from={first} /> : null;
}

function Layer({
  color,
  radius,
  style,
  level,
  from,
}: Pick<StateLayerProps, "color" | "radius" | "style"> & {
  level: number;
  /** The level it starts at: 0, or the one it was first drawn with. */
  from: number;
}) {
  const opacity = useSharedValue(from);
  const shown = useRef(from);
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
