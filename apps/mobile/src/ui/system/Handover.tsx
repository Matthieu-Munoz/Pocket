// The skeleton gives way to what it stood for (06-motion § Screen arrival,
// Skeleton → content): it fades out where it was, under the content already
// in its place, whose rows arrive over it. Itself, it never moves or pulses.
// Out of the flow as it leaves, out of reach and out of TalkBack.
//
//   <Handover waiting={loading} skeleton={<PocketSkeleton />}>
//     {loading ? null : <Page />}
//   </Handover>
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { EXIT_FADE } from "../motion";
import { useLastShown } from "./last-shown";

export function Handover({
  waiting,
  after = 0,
  gap = 0,
  skeleton,
  children,
}: {
  waiting: boolean;
  /** Blank this long before the skeleton. */
  after?: number;
  /** The parent's `gap`: the leaving skeleton takes none. */
  gap?: number;
  skeleton: ReactNode;
  children: ReactNode;
}) {
  const [shown, setShown] = useState(waiting && after === 0);
  const last = useLastShown(skeleton, waiting);
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!waiting) return;
    opacity.value = 1;
    if (after === 0) {
      setShown(true);
      return;
    }
    const timer = setTimeout(() => setShown(true), after);
    return () => clearTimeout(timer);
  }, [waiting, after, opacity]);
  // Not shown yet, there is nothing to hand over: the content is just there.
  const leaving = shown && !waiting;
  const left = useRef(false);
  useEffect(() => {
    if (left.current === leaving) return;
    left.current = leaving;
    if (!leaving) return;
    opacity.value = withTiming(0, EXIT_FADE);
    const timer = setTimeout(() => setShown(false), EXIT_FADE.duration);
    return () => clearTimeout(timer);
  }, [leaving, opacity]);
  const fading = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <>
      {shown ? (
        <View
          collapsable={false}
          pointerEvents={leaving ? "none" : "auto"}
          importantForAccessibility={leaving ? "no-hide-descendants" : "auto"}
          style={leaving && [styles.anchor, { marginBottom: -gap }]}
        >
          <Animated.View style={[leaving && styles.over, fading]}>
            {last}
          </Animated.View>
        </View>
      ) : null}
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  // Where it stood, taking no room: the content starts there.
  anchor: { height: 0 },
  over: { position: "absolute", top: 0, left: 0, right: 0 },
});
