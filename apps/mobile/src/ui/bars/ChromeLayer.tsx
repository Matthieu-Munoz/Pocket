// The chrome over a tab's content. A tab that hides it (a full-screen search)
// fades it out within `exit`, inert, and it comes back the same way; opacity
// only, so reduced motion keeps it.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { EXIT_FADE } from "../motion";

export function ChromeLayer({
  shown,
  children,
}: {
  shown: boolean;
  children: ReactNode;
}) {
  const [drawn, setDrawn] = useState(shown);
  if (shown && !drawn) setDrawn(true);
  const opacity = useSharedValue(shown ? 1 : 0);
  const was = useRef(shown);
  useEffect(() => {
    if (was.current === shown) return;
    was.current = shown;
    opacity.value = withTiming(shown ? 1 : 0, EXIT_FADE);
    if (shown) return;
    const timer = setTimeout(() => setDrawn(false), EXIT_FADE.duration);
    return () => clearTimeout(timer);
  }, [shown, opacity]);
  const fading = useAnimatedStyle(() => ({ opacity: opacity.value }));
  if (!drawn) return null;
  return (
    <Animated.View
      pointerEvents={shown ? "box-none" : "none"}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
      style={[StyleSheet.absoluteFill, fading]}
    >
      {children}
    </Animated.View>
  );
}
