// The line under a field with no box while it has the focus (a form row, the
// editors' figure), or its error: it fades on `effectsFast` over the field's
// foot, which keeps its height (06-motion § Touch reactions, Text field).
import { motion } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { fadeFor } from "../motion";

const FADE = fadeFor(motion.standard.effectsFast);

export function FocusLine({
  color,
  height,
  bottom = 0,
}: {
  /** Null: none. The last one stays while it fades out. */
  color: string | null;
  height: number;
  bottom?: number;
}) {
  const [last, setLast] = useState(color);
  if (color !== null && color !== last) setLast(color);
  const on = color !== null;
  const opacity = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    opacity.value = withSpring(on ? 1 : 0, FADE);
  }, [on, opacity]);
  const fading = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      testID="focus-line"
      pointerEvents="none"
      style={[
        styles.line,
        { height, bottom, backgroundColor: last ?? "transparent" },
        fading,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  line: { position: "absolute", left: 0, right: 0 },
});
