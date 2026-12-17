import { motion } from "@pocket/tokens";
import { useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSessionStore } from "../session-store";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

import { activityReturn } from "./session";

// The route can take time to close. Consume the event on the destination
// only, so the fade has its full duration once the list is visible.
export function useActivityReturn() {
  const focused = useIsFocused();
  const [pending] = useSessionStore(activityReturn);
  const [visible, show] = useState<typeof pending>(null);
  useEffect(() => {
    if (!focused) show(null);
    else if (pending && activityReturn.get() === pending) {
      show(pending);
      activityReturn.set(null);
    }
  }, [pending, focused]);
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => show(null), motion.budget.plan * 2);
    return () => clearTimeout(timer);
  }, [visible]);
  return visible;
}

export function ReturnTint({ event }: { event: object }) {
  const { pocket } = useTheme();
  const opacity = useSharedValue(1);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a second save on the same row restarts its tint
  useEffect(() => {
    opacity.value = 1;
    opacity.value = withDelay(
      motion.budget.plan,
      withTiming(0, {
        duration: motion.budget.plan,
        reduceMotion: ReduceMotion.Never,
      }),
      ReduceMotion.Never,
    );
  }, [event, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: 10, backgroundColor: withOpacity(pocket.action, 0.12) },
        fade,
      ]}
    />
  );
}
