// The back-to-now accessory (bars spec § Back-to-now accessory), above the
// dock while the focused month tab is away from the current month.
import { corner, elevation, motion, size, space } from "@pocket/tokens";
import { StyleSheet, Text } from "react-native";
import Animated, {
  type EntryAnimationsValues,
  type ExitAnimationsValues,
  withSpring,
} from "react-native-reanimated";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { Icon } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { DOCK_LABEL_SCALE_CAP } from "./dock-geometry";

/** The accessory's rise: fade and 10dp up (no token; the spec's number). */
const RISE = 10;
const SPATIAL_FAST = springFor(motion.expressive.spatialFast);
const EFFECTS = springFor(motion.expressive.effectsDefault);

/**
 * _Revenir à décembre_ (bars spec § Back-to-now accessory): a 40dp tonal
 * pill centred on the screen, rising in on `spring.spatial.fast` (fade and
 * 10dp up) and leaving the same way; under reduced motion, the fade alone.
 * Its label stops growing at 1.15, as the dock's does, so at 200 % the pill
 * stays about 200dp wide; it floats over content like the dock, and
 * scrolling clears what it covers at rest.
 */
export function BackToNowAccessory({
  label,
  bottom,
  onPress,
}: {
  label: string;
  bottom: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const rise = reduced ? 0 : RISE;
  const entering = (_v: EntryAnimationsValues) => {
    "worklet";
    return {
      initialValues: { opacity: 0, transform: [{ translateY: rise }] },
      animations: {
        opacity: withSpring(1, EFFECTS),
        transform: [{ translateY: withSpring(0, SPATIAL_FAST) }],
      },
    };
  };
  const exiting = (_v: ExitAnimationsValues) => {
    "worklet";
    return {
      initialValues: { opacity: 1, transform: [{ translateY: 0 }] },
      animations: {
        opacity: withSpring(0, EFFECTS),
        transform: [{ translateY: withSpring(rise, SPATIAL_FAST) }],
      },
    };
  };
  return (
    <Animated.View
      entering={entering}
      exiting={exiting}
      pointerEvents="box-none"
      style={[styles.accessoryRow, { bottom }]}
    >
      <RingPressable
        ring={{
          radius: corner.full,
          inside: true,
          color: colors.onPrimaryContainer,
        }}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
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
          {label}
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
