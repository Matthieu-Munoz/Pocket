// Pocket's segmented buttons (pocket-controls § Segmented buttons): one
// choice among 2 or 3 (4 or more use radio buttons or a select), a pill row
// with a 1.5dp outlineVariant border; the selected segment on
// primaryContainer with a check. TalkBack hears a radio group named by
// `label`. No base: segments select, they don't press.
//
// The 48dp target is layout, not hitSlop: Android drops a touch outside a
// parent's box (and outside any `overflow: "hidden"` one) before it reads a
// child's hitSlop. So the row doesn't clip, each segment is a 48dp tall
// pressable drawing its part of the pill 4dp in, and pressed is a 10% layer
// on that visible face, no ripple, which would fill the whole target (R20,
// `target-layout.ts`).
//
// Selecting (R21, 06-motion § Selected segment): segments are equal, so the
// check fades and scales in at the label's start while its slot opens and
// the label shifts inside the segment (`spatial.fast`); the fill changes on
// `effects.fast`. Reduced motion: the check cross-fades, the slot opens at
// once. Keyboard focus (R18): an inset 2dp ring, `primary`, or
// `onPrimaryContainer` on the selected fill, over a 10% focus layer.
//
// Large text (10-accessibility § Text size and zoom: rows reflow from 130 %,
// nothing truncated). From 130 % (`stacksAt`) the segments stack,
// as buttons that don't fit at a large font scale do (system-components §
// Dialogs): each a 48dp row of the group's full width, its label unclamped,
// the pill's ends at the top and the bottom. They go back to a row only
// when each label's one-line width, measured on hidden copies, fits its
// equal share with the check beside it (`segmentsFit`: Plan's two segments
// at 200 %). Below 130 % they stay a row of one-line labels.
import { corner, motion, size, space } from "@pocket/tokens";
import { useEffect, useState } from "react";
import {
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  interpolateColor,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import { type Theme, withOpacity } from "../theme-map";
import { haptic } from "./haptics";
import { Icon, type SymbolName } from "./Icon";
import { segmentsFit } from "./segment-fit";
import { segmentFocusRing, segmentLook } from "./selection-look";
import { SEGMENT_INSET } from "./target-layout";
import { useReducedMotion } from "./useReducedMotion";

const FILL_SPRING = {
  ...springFor(motion.expressive.effectsFast),
  reduceMotion: ReduceMotion.Never,
};
const CHECK_SPRING = springFor(motion.expressive.spatialFast);
/** Stacked, the group's ends keep the pill's rounding: half a segment's height. */
const STACKED_END = size.touchTarget / 2;

type Measure = { key: string; row: number; labels: (number | undefined)[] };

export type SegmentOption<V extends string> = {
  value: V;
  label: string;
  icon?: SymbolName;
};

/** Two or three segments; four or more options use radio buttons or a select. */
export type SegmentOptions<V extends string> =
  | readonly [SegmentOption<V>, SegmentOption<V>]
  | readonly [SegmentOption<V>, SegmentOption<V>, SegmentOption<V>];

export type SegmentedButtonsProps<V extends string> = {
  /** The group's name for TalkBack (_Type_). */
  label: string;
  options: SegmentOptions<V>;
  value: V;
  onChange: (value: V) => void;
  disabled?: boolean;
  testID?: string;
};

export function SegmentedButtons<V extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  testID,
}: SegmentedButtonsProps<V>) {
  const theme = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const last = options.length - 1;
  // The row's width and each label's one-line width, measured again when
  // the labels, the window or the font scale change.
  const key = `${options.map((o) => o.label).join("|")}|${width}|${fontScale}`;
  const [measure, setMeasure] = useState<Measure>({
    key,
    row: 0,
    labels: [],
  });
  const measured = measure.key === key ? measure : { key, row: 0, labels: [] };
  const fit = segmentsFit(
    measured.row,
    options.map((_, i) => measured.labels[i]),
  );
  const large = stacksAt(fontScale);
  const stacked = large && fit !== true;
  const update = (change: (m: Measure) => Measure) =>
    setMeasure((m) => change(m.key === key ? m : { key, row: 0, labels: [] }));
  const onRow = (e: LayoutChangeEvent) => {
    const row = e.nativeEvent.layout.width;
    update((m) => (m.row === row ? m : { ...m, row }));
  };
  const onLabel = (i: number) => (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    update((m) => {
      if (m.labels[i] === w) return m;
      const labels = [...m.labels];
      labels[i] = w;
      return { ...m, labels };
    });
  };
  const labelStyle = textStyle("labelLarge");
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      testID={testID}
      onLayout={onRow}
      style={stacked ? styles.column : styles.row}
    >
      {/* Each label on one line at its own width, unseen: what it needs. */}
      {large ? (
        <View pointerEvents="none" style={styles.measure}>
          {options.map((option, i) => (
            <Text
              key={option.value}
              onLayout={onLabel(i)}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={labelStyle}
            >
              {option.label}
            </Text>
          ))}
        </View>
      ) : null}
      {options.map((option, i) => (
        <Segment
          key={option.value}
          option={option}
          selected={option.value === value}
          first={i === 0}
          last={i === last}
          stacked={stacked}
          disabled={disabled}
          theme={theme}
          onSelect={() => onChange(option.value)}
        />
      ))}
    </View>
  );
}

function Segment<V extends string>({
  option,
  selected,
  first,
  last,
  stacked,
  disabled,
  theme,
  onSelect,
}: {
  option: SegmentOption<V>;
  selected: boolean;
  first: boolean;
  last: boolean;
  /** One segment a row, full width (the labels don't fit side by side). */
  stacked: boolean;
  disabled: boolean;
  theme: Theme;
  onSelect: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const look = segmentLook(selected, disabled, theme);
  const rest = segmentLook(false, disabled, theme);
  const chosen = segmentLook(true, disabled, theme);
  const frame = rest.border ?? undefined;

  const fill = useSharedValue(selected ? 1 : 0);
  const check = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    fill.value = withSpring(selected ? 1 : 0, FILL_SPRING);
    check.value = reducedMotion
      ? withSpring(selected ? 1 : 0, FILL_SPRING)
      : withSpring(selected ? 1 : 0, CHECK_SPRING);
  }, [selected, reducedMotion, fill, check]);

  const faceColor = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      fill.value,
      [0, 1],
      [rest.fill ?? "transparent", chosen.fill ?? "transparent"],
    ),
  }));
  const labelColor = useAnimatedStyle(() => ({
    color: interpolateColor(fill.value, [0, 1], [rest.content, chosen.content]),
  }));
  // Without an icon of its own the check's slot opens (at once when reduced).
  const slot = useAnimatedStyle(() => ({
    width: option.icon
      ? size.iconInline
      : reducedMotion
        ? selected
          ? size.iconInline
          : 0
        : Math.max(0, check.value) * size.iconInline,
    marginRight: option.icon
      ? space[2]
      : reducedMotion
        ? selected
          ? space[2]
          : 0
        : Math.max(0, check.value) * space[2],
  }));
  const checkIn = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, check.value)),
    transform: [{ scale: reducedMotion ? 1 : Math.max(0, check.value) }],
  }));
  const iconOut = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(1, Math.max(0, check.value)),
  }));
  const radii = stacked
    ? [first ? styles.top : null, last ? styles.bottom : null]
    : [first ? styles.first : null, last ? styles.last : null];

  return (
    <Pressable
      onPress={() => {
        if (selected) return;
        haptic("segmentTick");
        onSelect();
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={option.label}
      accessibilityState={{ checked: selected, disabled }}
      style={stacked ? styles.segmentStacked : styles.segment}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            styles.face,
            stacked
              ? {
                  ...styles.faceStacked,
                  borderColor: frame,
                  borderBottomWidth: last ? size.fieldBorder : 0,
                }
              : {
                  borderColor: frame,
                  borderRightWidth: last ? size.fieldBorder : 0,
                },
            faceColor,
            ...radii,
          ]}
        >
          <Animated.View style={[styles.slot, slot]}>
            {option.icon ? (
              <Animated.View style={[StyleSheet.absoluteFill, iconOut]}>
                <Icon
                  name={option.icon}
                  size={size.iconInline}
                  color={look.content}
                />
              </Animated.View>
            ) : null}
            <Animated.View style={[styles.check, checkIn]}>
              <Icon
                name="check"
                size={size.iconInline}
                color={chosen.content}
              />
            </Animated.View>
          </Animated.View>
          <Animated.Text
            // Stacked, a label has the whole width and is never clamped.
            numberOfLines={stacked ? undefined : 1}
            style={[textStyle("labelLarge"), styles.label, labelColor]}
          >
            {option.label}
          </Animated.Text>
          {(pressed || focused) && !disabled ? (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: withOpacity(
                    look.content,
                    pressed
                      ? motion.stateLayer.pressed
                      : motion.stateLayer.focus,
                  ),
                },
              ]}
            />
          ) : null}
          {focused && !disabled ? (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                styles.ring,
                { borderColor: segmentFocusRing(selected, theme) },
                ...radii,
              ]}
            />
          ) : null}
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // A row that doesn't clip: the segments stretch to the same height.
  row: { flexDirection: "row", alignSelf: "stretch" },
  column: { flexDirection: "column", alignSelf: "stretch" },
  // The hidden copies measuring each label: out of the layout, unseen.
  measure: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    alignItems: "flex-start",
    opacity: 0,
  },
  segment: { flex: 1, paddingVertical: SEGMENT_INSET },
  segmentStacked: { alignSelf: "stretch" },
  // Each segment draws its top, bottom and start border: the start border of
  // all but the first is the divider; the last also closes the pill.
  face: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: size.button,
    paddingHorizontal: space[3],
    borderTopWidth: size.fieldBorder,
    borderBottomWidth: size.fieldBorder,
    borderLeftWidth: size.fieldBorder,
    overflow: "hidden",
  },
  // Stacked: each face is its 48dp target, the start and end borders drawn,
  // the top one the divider; the last also closes the group.
  faceStacked: {
    minHeight: size.touchTarget,
    borderTopWidth: size.fieldBorder,
    borderLeftWidth: size.fieldBorder,
    borderRightWidth: size.fieldBorder,
  },
  slot: { height: size.iconInline, overflow: "hidden" },
  check: { width: size.iconInline, height: size.iconInline },
  first: {
    borderTopLeftRadius: corner.full,
    borderBottomLeftRadius: corner.full,
  },
  last: {
    borderTopRightRadius: corner.full,
    borderBottomRightRadius: corner.full,
  },
  top: {
    borderTopLeftRadius: STACKED_END,
    borderTopRightRadius: STACKED_END,
  },
  bottom: {
    borderBottomLeftRadius: STACKED_END,
    borderBottomRightRadius: STACKED_END,
  },
  label: { flexShrink: 1 },
  // The inset focus ring (10-accessibility § Keyboard): 2dp inside the face.
  ring: { borderWidth: size.fieldBorderFocus },
});
