// One choice among three in an object's sheet (home.md § Testing a purchase):
// a plain strip in one outline, the chosen one filled, no check and nothing
// between them. From 130 % text they go one under the other.
import { lock, motion, size, space } from "@pocket/tokens";
import { useEffect, useState } from "react";
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { haptic } from "../system/haptics";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { objectSize } from "./object-type";

const HEIGHT = lock.size.objectRow;
/** To a 48dp target, over and under what is drawn. */
const ROOM = (size.touchTarget - HEIGHT) / 2;
const FILL = {
  ...springFor(motion.expressive.effectsFast),
  reduceMotion: ReduceMotion.Never,
};

export type Choice<V extends string> = { value: V; label: string };

export function ChoiceStrip<V extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly Choice<V>[];
  value: V;
  onChange: (value: V) => void;
}) {
  const { colors } = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  return (
    <View accessibilityRole="radiogroup" style={styles.group}>
      {/* Under the choices: the chosen one covers its part of it. */}
      <View
        pointerEvents="none"
        style={[
          styles.outline,
          stacked && styles.stackedCorners,
          { borderColor: colors.outlineVariant },
        ]}
      />
      <View style={stacked ? null : styles.strip}>
        {options.map((option, i) => (
          <Segment
            key={option.value}
            label={option.label}
            selected={option.value === value}
            stacked={stacked}
            corners={corners(i === 0, i === options.length - 1, stacked)}
            onPress={() => {
              if (option.value === value) return;
              haptic("segmentTick");
              onChange(option.value);
            }}
          />
        ))}
      </View>
    </View>
  );
}

/** The strip's ends are round; what is between them is square. */
const corners = (first: boolean, last: boolean, stacked: boolean) => ({
  borderTopLeftRadius: first ? HEIGHT / 2 : 0,
  borderBottomRightRadius: last ? HEIGHT / 2 : 0,
  borderTopRightRadius: (stacked ? first : last) ? HEIGHT / 2 : 0,
  borderBottomLeftRadius: (stacked ? last : first) ? HEIGHT / 2 : 0,
});

function Segment({
  label,
  selected,
  stacked,
  corners,
  onPress,
}: {
  label: string;
  selected: boolean;
  stacked: boolean;
  corners: ViewStyle;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const [pressed, setPressed] = useState(false);
  const fill = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    fill.value = withSpring(selected ? 1 : 0, FILL);
  }, [selected, fill]);
  const chosen = useAnimatedStyle(() => ({ opacity: fill.value }));
  const color = selected ? colors.onPrimaryContainer : colors.onSurface;
  return (
    <RingPressable
      ring={{ radius: HEIGHT / 2, inside: true }}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={stacked ? styles.row : styles.segment}
    >
      <View pointerEvents="none" style={[styles.face, corners]}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.primaryContainer },
            chosen,
          ]}
        />
        {pressed ? (
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: withOpacity(color, motion.stateLayer.pressed),
              },
            ]}
          />
        ) : null}
        <Animated.Text
          style={[
            textStyle(selected ? "titleSmall" : "labelLarge"),
            styles.label,
            { color },
          ]}
        >
          {label}
        </Animated.Text>
      </View>
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  group: { marginVertical: space[3] - ROOM },
  strip: { flexDirection: "row" },
  segment: { flex: 1, paddingVertical: ROOM },
  row: { minHeight: size.touchTarget },
  face: {
    flexGrow: 1,
    minHeight: HEIGHT,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space[1],
    overflow: "hidden",
  },
  label: { ...objectSize("label"), textAlign: "center" },
  outline: {
    ...StyleSheet.absoluteFill,
    top: ROOM,
    bottom: ROOM,
    borderWidth: size.fieldBorder,
    borderRadius: HEIGHT / 2,
  },
  stackedCorners: { top: 0, bottom: 0 },
});
