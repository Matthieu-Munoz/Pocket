// Something small that is there or not, in a place of its own: a field's
// error icon, the search's _Effacer_, a badge's dot (06-motion § Touch
// reactions). It fades in on `effectsFast` and out within the 150 ms of
// `exit`, its last content kept, out of reach and out of TalkBack. Its room
// comes and goes at once: what pushes the lines under it is a `Reveal`.
// Drawn shown, it is still. Reduced motion keeps it: opacity only. `slow`:
// a state that settles in (a level gone, its hatch).
//
//   <Fade shown={value !== ""}><IconButton icon="close" … /></Fade>
import { motion } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { EXIT_FADE, fadeFor } from "../motion";
import { useLastShown } from "./last-shown";

const FADE = fadeFor(motion.expressive.effectsFast);
const SLOW = fadeFor(motion.expressive.effectsSlow);

export function Fade({
  shown,
  slow = false,
  style,
  children,
}: {
  shown: boolean;
  slow?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const [drawn, setDrawn] = useState(shown);
  if (shown && !drawn) setDrawn(true);
  const content = useLastShown(children, shown);
  const opacity = useSharedValue(shown ? 1 : 0);
  const was = useRef(shown);
  useEffect(() => {
    if (was.current === shown) return;
    was.current = shown;
    if (shown) {
      opacity.value = withSpring(1, slow ? SLOW : FADE);
      return;
    }
    opacity.value = withTiming(0, EXIT_FADE);
    const timer = setTimeout(() => setDrawn(false), EXIT_FADE.duration);
    return () => clearTimeout(timer);
  }, [shown, slow, opacity]);
  const fading = useAnimatedStyle(() => ({ opacity: opacity.value }));
  if (!drawn) return null;
  return (
    <Animated.View
      pointerEvents={shown ? "auto" : "none"}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
      style={[style, fading]}
    >
      {content}
    </Animated.View>
  );
}
