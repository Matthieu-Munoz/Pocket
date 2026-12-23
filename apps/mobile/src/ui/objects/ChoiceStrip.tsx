// One choice among three in an object's sheet (home.md § Testing a purchase):
// a plain strip in one outline, the chosen one filled, no check and nothing
// between them. From 130 % text they go one under the other. The fill slides
// to the next choice (M11), its label's colour and weight cross-fading.
import { lock, motion, size, space } from "@pocket/tokens";
import { useEffect, useState } from "react";
import {
  type LayoutChangeEvent,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { fadeFor } from "../motion";
import { haptic } from "../system/haptics";
import { RingPressable } from "../system/RingPressable";
import { SlidingTint, useChosenBox } from "../system/SlidingTint";
import { StateLayer } from "../system/StateLayer";
import { useTheme } from "../theme";
import { objectSize } from "./object-type";

const HEIGHT = lock.size.objectRow;
/** To a 48dp target, over and under what is drawn. */
const ROOM = (size.touchTarget - HEIGHT) / 2;
const FILL = fadeFor(motion.expressive.effectsFast);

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
  const { rect, onBox } = useChosenBox(value);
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
      <SlidingTint
        rect={rect}
        at={value}
        color={colors.primaryContainer}
        inset={stacked ? 0 : ROOM}
        style={styles.round}
      />
      <View style={stacked ? null : styles.strip}>
        {options.map((option, i) => (
          <Segment
            key={option.value}
            label={option.label}
            selected={option.value === value}
            fills={rect === null}
            onLayout={onBox(option.value)}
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
  fills,
  onLayout,
  onPress,
}: {
  label: string;
  selected: boolean;
  stacked: boolean;
  corners: ViewStyle;
  /** It draws its own fill: nothing slides under it. */
  fills: boolean;
  onLayout: (e: LayoutChangeEvent) => void;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const [pressed, setPressed] = useState(false);
  const fill = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    fill.value = withSpring(selected ? 1 : 0, FILL);
  }, [selected, fill]);
  const chosen = useAnimatedStyle(() => ({ opacity: fill.value }));
  const rest = useAnimatedStyle(() => ({ opacity: 1 - fill.value }));
  const looks = {
    chosen: (
      <Animated.Text
        key="chosen"
        style={[
          textStyle("titleSmall"),
          styles.label,
          { color: colors.onPrimaryContainer },
          chosen,
        ]}
      >
        {label}
      </Animated.Text>
    ),
    rest: (
      <Animated.Text
        key="rest"
        style={[
          textStyle("labelLarge"),
          styles.label,
          { color: colors.onSurface },
          rest,
        ]}
      >
        {label}
      </Animated.Text>
    ),
  };
  return (
    <RingPressable
      ring={{ radius: HEIGHT / 2, inside: true }}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      layer={false}
      onLayout={onLayout}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={stacked ? styles.row : styles.segment}
    >
      <View pointerEvents="none" style={[styles.face, corners]}>
        {fills ? (
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: colors.primaryContainer },
              chosen,
            ]}
          />
        ) : null}
        <StateLayer
          color={selected ? colors.onPrimaryContainer : colors.onSurface}
          pressed={pressed}
        />
        {/* The label as it is now sets the line; the other fades over it. */}
        {selected ? looks.chosen : looks.rest}
        <View style={styles.other}>{selected ? looks.rest : looks.chosen}</View>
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
  round: { borderRadius: HEIGHT / 2 },
  other: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space[1],
  },
});
