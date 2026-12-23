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

// Only the decorative fill interpolates, by transform; a new operation starts
// again from nothing at once. The host owns the reported value,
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
      reduced || percent <= 0 ? percent : withSpring(percent, REPORT);
  }, [percent, value, reduced]);
  const style = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.min(1, Math.max(0, value.value / 100)) }],
  }));
  return (
    <Animated.View
      accessible={false}
      style={[
        {
          width: "100%",
          height: "100%",
          backgroundColor: color,
          transformOrigin: "left",
        },
        style,
      ]}
    />
  );
}
