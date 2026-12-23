// `expand_more`, turned 180° while open on `spatialFast` (06-motion § Touch
// reactions, Two-state icon). Reduced motion: it cross-fades to
// `expand_less`, without the turn. Hidden from TalkBack like any icon: the
// control that holds it says `expanded`.
//
//   <Chevron open={open} color={colors.onSurfaceVariant} />
import { motion } from "@pocket/tokens";
import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { fadeFor, springFor } from "../motion";
import { Icon } from "./Icon";
import { useReducedMotion } from "./useReducedMotion";

const TURN = springFor(motion.expressive.spatialFast);
const FADE = fadeFor(motion.expressive.effectsFast);

export function Chevron({
  open,
  color,
  size,
}: {
  open: boolean;
  color: string;
  size?: number;
}) {
  const reduced = useReducedMotion();
  const turn = useSharedValue(open ? 1 : 0);
  const shown = useRef(open);
  useEffect(() => {
    if (shown.current === open) return;
    shown.current = open;
    turn.value = withSpring(open ? 1 : 0, reduced ? FADE : TURN);
  }, [open, reduced, turn]);
  const turning = useAnimatedStyle(() => ({
    transform: [{ rotate: `${reduced ? 0 : turn.value * 180}deg` }],
    opacity: reduced ? 1 - turn.value : 1,
  }));
  const fadingIn = useAnimatedStyle(() => ({
    opacity: reduced ? turn.value : 0,
  }));
  return (
    <View style={styles.chevron}>
      <Animated.View style={turning}>
        <Icon name="expand_more" color={color} size={size} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, fadingIn]}>
        <Icon name="expand_less" color={color} size={size} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Beside words that wrap, it keeps its size.
  chevron: { flexShrink: 0 },
});
