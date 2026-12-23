// Where the slips stand, above the pocket. The last one gone, the page comes
// up by the mouth's height (`home.slip.last`…): `SlipStack`'s.
import { motion, space } from "@pocket/tokens";
import { type ReactNode, useLayoutEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { springFor } from "../motion";

const CLOSE = springFor(motion.standard.spatialDefault);

/**
 * The last slip gone, the page comes up by the mouth's height. The closing's
 * first frame is drawn before its height can move: until then a room as tall
 * as the slip holds the page where it is.
 */
export function Mouth({
  closing,
  children,
}: {
  closing: boolean;
  children: ReactNode;
}) {
  const [tall, setTall] = useState(0);
  const height = useSharedValue<number | null>(null);
  useLayoutEffect(() => {
    if (closing) {
      height.value = tall;
      height.value = withSpring(0, CLOSE);
      // Only when a slip is back: the closed mouth goes as it is.
    } else if (height.get() !== null) height.value = null;
  }, [closing, tall, height]);
  const style = useAnimatedStyle(() => ({
    height: height.value === null ? "auto" : Math.max(0, height.value),
  }));
  return (
    <Animated.View
      style={[styles.mouth, style]}
      onLayout={(e) => {
        if (!closing) setTall(e.nativeEvent.layout.height);
      }}
    >
      {closing ? <View style={{ height: tall }} /> : children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mouth: { paddingHorizontal: space[2], justifyContent: "flex-end" },
});
