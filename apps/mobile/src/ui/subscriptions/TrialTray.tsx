// The tray of _Tester sans_ (`ahead.subscription.trial`): it rises from the
// screen's foot on `standard.spatialSlow` as the trial starts, and goes back
// down within `exit` when it ends, its last words kept and out of reach. Its
// room is there from the first frame, so the list moves once. Asked back on
// its way out, it turns round. Reduced motion: it fades in place.
//
// Mounted while it is open or leaving: the screen keeps the dock away as long.
import { motion } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef } from "react";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { EXIT, EXIT_FADE, fadeFor, springFor } from "../motion";
import { useLastShown } from "../system/last-shown";
import { useReducedMotion } from "../system/useReducedMotion";

const RISE = springFor(motion.standard.spatialSlow);
const FADE = fadeFor(motion.standard.effectsDefault);

export function TrialTray({
  open,
  onGone,
  children,
}: {
  open: boolean;
  onGone: () => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const content = useLastShown(children, open);
  const y = useSharedValue(0);
  // Unseen until its height is known.
  const opacity = useSharedValue(0);
  const tall = useRef(0);
  const enter = () => {
    y.value = reduced ? 0 : withSpring(0, RISE);
    opacity.value = reduced ? withSpring(1, FADE) : 1;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: when it opens or leaves
  useEffect(() => {
    if (open) {
      if (tall.current > 0) enter();
      return;
    }
    if (reduced) opacity.value = withTiming(0, EXIT_FADE);
    else y.value = withTiming(tall.current, EXIT);
    const timer = setTimeout(onGone, EXIT.duration);
    return () => clearTimeout(timer);
  }, [open]);
  const moving = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: y.value }],
  }));
  return (
    <Animated.View
      pointerEvents={open ? "auto" : "none"}
      importantForAccessibility={open ? "auto" : "no-hide-descendants"}
      onLayout={(e) => {
        const first = tall.current === 0;
        tall.current = e.nativeEvent.layout.height;
        if (!first || !open) return;
        if (!reduced) y.value = tall.current;
        enter();
      }}
      style={moving}
    >
      {content}
    </Animated.View>
  );
}
