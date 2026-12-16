import { motion } from "@pocket/tokens";
import { useLayoutEffect } from "react";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { springFor } from "../motion";
import { useReducedMotion } from "./useReducedMotion";

const REPORT = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};

// Only the decorative fill interpolates. The host owns the reported value,
// the accessible name and the operation itself.
export function ProgressFill({
  percent,
  color,
}: {
  percent: number;
  color: string;
}) {
  const reduced = useReducedMotion();
  const value = useSharedValue(percent);
  useLayoutEffect(() => {
    value.value =
      reduced || percent <= 0 || percent >= 100
        ? percent
        : withSpring(percent, REPORT);
  }, [percent, value, reduced]);
  const style = useAnimatedStyle(() => ({
    width: `${Math.min(100, Math.max(0, value.value))}%` as const,
  }));
  return (
    <Animated.View
      accessible={false}
      style={[{ height: "100%", backgroundColor: color }, style]}
    />
  );
}
