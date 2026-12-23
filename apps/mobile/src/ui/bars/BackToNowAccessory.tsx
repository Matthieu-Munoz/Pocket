// The back-to-now accessory (bars spec § Back-to-now accessory), above the
// dock while the focused month tab is away from the current month.
import { corner, elevation, motion, size, space } from "@pocket/tokens";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { StyleSheet, Text } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { textStyle } from "../fonts";
import { EXIT, EXIT_FADE, fadeFor, springFor } from "../motion";
import { Icon } from "../system/Icon";
import { useLastShown } from "../system/last-shown";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { DOCK_LABEL_SCALE_CAP } from "./dock-geometry";

/** The accessory's rise: fade and 10dp up (no token; the spec's number). */
const RISE = 10;
const SPATIAL_FAST = springFor(motion.expressive.spatialFast);
const EFFECTS = fadeFor(motion.expressive.effectsDefault);

/**
 * _Revenir à décembre_ (bars spec § Back-to-now accessory): a 40dp tonal
 * pill centred on the screen, rising in on `spring.spatial.fast` (fade and
 * 10dp up) and leaving the same way within `exit`, its words kept and out of
 * reach; under reduced motion, the fades alone.
 * Its label stops growing at 1.15, as the dock's does, so at 200 % the pill
 * stays about 200dp wide; it floats over content like the dock, and
 * scrolling clears what it covers at rest.
 */
export function BackToNowAccessory({
  label,
  bottom,
  onPress,
}: {
  /** Null on the current month. */
  label: string | null;
  bottom: number;
  onPress: () => void;
}) {
  const shown = label !== null;
  const words = useLastShown(label, shown);
  const [drawn, setDrawn] = useState(shown);
  if (shown && !drawn) setDrawn(true);
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(shown ? 1 : 0);
  const y = useSharedValue(shown ? 0 : RISE);
  const was = useRef(shown);
  useLayoutEffect(() => {
    if (was.current === shown) return;
    was.current = shown;
    opacity.value = shown ? withSpring(1, EFFECTS) : withTiming(0, EXIT_FADE);
    if (reduced) y.value = 0;
    else y.value = shown ? withSpring(0, SPATIAL_FAST) : withTiming(RISE, EXIT);
  }, [shown, reduced, opacity, y]);
  useEffect(() => {
    if (shown) return;
    const timer = setTimeout(() => setDrawn(false), EXIT.duration);
    return () => clearTimeout(timer);
  }, [shown]);
  const moving = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: y.value }],
  }));
  if (!drawn || words === null) return null;
  return (
    <Animated.View
      pointerEvents={shown ? "box-none" : "none"}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
      style={[styles.accessoryRow, { bottom }, moving]}
    >
      <RingPressable
        ring={{
          radius: corner.full,
          inside: true,
          color: colors.onPrimaryContainer,
        }}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={words}
        // 40dp tall: 4dp more each way makes the 48dp target.
        hitSlop={(size.touchTarget - size.monthCapsule) / 2}
        android_ripple={{
          color: withOpacity(
            colors.onPrimaryContainer,
            motion.stateLayer.pressed,
          ),
          foreground: true,
        }}
        style={[styles.accessory, { backgroundColor: colors.primaryContainer }]}
      >
        <Icon
          name="undo"
          color={colors.onPrimaryContainer}
          size={size.iconDense}
        />
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={DOCK_LABEL_SCALE_CAP}
          style={[
            textStyle("labelLarge"),
            { color: colors.onPrimaryContainer },
          ]}
        >
          {words}
        </Text>
      </RingPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  accessoryRow: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  accessory: {
    height: size.monthCapsule,
    flexDirection: "row",
    alignItems: "center",
    gap: space["1half"],
    paddingStart: space[3],
    paddingEnd: space[4],
    borderRadius: corner.full,
    overflow: "hidden",
    elevation: elevation.level1,
  },
});
