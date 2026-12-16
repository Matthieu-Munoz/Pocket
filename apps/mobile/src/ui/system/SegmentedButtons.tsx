// Pocket's segmented buttons (pocket-controls § Segmented buttons): one
// choice among 2 or 3 (4 or more use radio buttons or a select), a pill row
// with a 1.5dp outlineVariant border; the selected segment on
// primaryContainer with a check (dark mode: tonal secondaryContainer, audit
// P13). TalkBack hears a radio group named by
// `label`. No base: segments select, they don't press.
//
// The 48dp target is layout, not hitSlop: Android drops a touch outside a
// parent's box (and outside any `overflow: "hidden"` one) before it reads a
// child's hitSlop. So the row doesn't clip, each segment is a 48dp tall
// pressable drawing its part of the pill 4dp in, and pressed is a 10% layer
// on that visible face, no ripple, which would fill the whole target (R20,
// `target-layout.ts`).
//
// Selecting (R21, 06-motion § Selected segment): the check fades and scales
// in at the label's start while its slot opens, and the label shifts inside
// an equal segment or widens one sized to its content (`spatial.fast`); the fill changes on
// `effects.fast`. Reduced motion: the check cross-fades, the slot opens at
// once. Keyboard focus (R18): an inset 2dp ring, `primary`, or
// `onPrimaryContainer` on the selected fill, over a 10% focus layer.
//
// Fitting (10-accessibility § Text size and zoom: nothing truncated). Each
// label's one-line width and the row's are measured on hidden copies
// (`useSegmentWidths`). Where a label and the check don't fit an equal share,
// the segments size to their content (`contentFits`: Add's three types
// beside close on a 360dp screen, G-25); where the check fits neither way it
// drops, the fill and the checked state still marking the selected one. When a label
// doesn't fit its share even without the check (`segmentsFit`), the segments
// stack, as buttons that don't fit at a large font scale do
// (system-components § Dialogs): each a 48dp row of the group's full width,
// its label unclamped, the pill's ends at the top and the bottom. From 130 %
// (`stacksAt`) they stack until measured to fit (Plan's two segments fit a
// row at 200 %); below, they stay a row until measured not to.
import { corner, motion, size, space } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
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
import { NO_FOCUS_HIGHLIGHT } from "./FocusRing";
import { haptic } from "./haptics";
import { Icon, type SymbolName } from "./Icon";
import { Pressable } from "./Pressable";
import { checkFits, contentFits, segmentsFit } from "./segment-fit";
import { segmentFocusRing, segmentLook } from "./selection-look";
import { SEGMENT_INSET } from "./target-layout";
import { useReducedMotion } from "./useReducedMotion";
import { useSegmentWidths } from "./useSegmentWidths";

const FILL_SPRING = {
  ...springFor(motion.expressive.effectsFast),
  reduceMotion: ReduceMotion.Never,
};
const CHECK_SPRING = springFor(motion.expressive.spatialFast);
/** Stacked, the group's ends keep the pill's rounding: half a segment's height. */
const STACKED_END = size.touchTarget / 2;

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
  /**
   * The group's name for TalkBack (_Type_). None for a view switch under a
   * title that already names it (Plan's _Lignes | À venir_).
   */
  label?: string;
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
  const { row, labels, onRow, onLabel } = useSegmentWidths(
    `${options.map((o) => o.label).join("|")}|${width}|${fontScale}`,
  );
  const widths = options.map((_, i) => labels[i]);
  const icons = options.map((o) => o.icon !== undefined);
  const even = widths.every((w) => checkFits(row, options.length, w) !== false);
  // Every label with a check doesn't fit an equal share: sized to their
  // content, they and the chosen one's check do (G-25).
  const sized = !even && contentFits(row, widths, icons) === true;
  const fit = sized || segmentsFit(row, widths, icons);
  const stacked = stacksAt(fontScale) ? fit !== true : fit === false;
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
      {options.map((option, i) => (
        <Segment
          key={option.value}
          option={option}
          selected={option.value === value}
          first={i === 0}
          last={i === last}
          stacked={stacked}
          sized={sized}
          check={
            sized ||
            checkFits(row, stacked ? 1 : options.length, widths[i]) === true
          }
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
  sized,
  check: checkFitting,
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
  /** As wide as its content, not an equal share of the row. */
  sized: boolean;
  /** The check fits beside the label (measured); without it, no slot opens. */
  check: boolean;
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
  // An option's own icon keeps its slot; otherwise the check's slot opens
  // (at once when reduced) where the check fits, and never where it doesn't.
  const hasSlot = option.icon !== undefined || checkFitting;
  const slot = useAnimatedStyle(() => ({
    width: option.icon
      ? size.iconInline
      : reducedMotion
        ? selected
          ? size.iconInline
          : 0
        : Math.min(1, Math.max(0, check.value)) * size.iconInline,
    marginRight: option.icon
      ? space[2]
      : reducedMotion
        ? selected
          ? space[2]
          : 0
        : Math.min(1, Math.max(0, check.value)) * space[2],
  }));
  const checkIn = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, check.value)),
    // Let the check settle past the target, never the measured slot.
    transform: [
      { scale: reducedMotion ? 1 : Math.max(0, check.value) },
      { rotate: `${reducedMotion ? 0 : (check.value - 1) * 12}deg` as const },
    ],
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
      // Its focus is the layer below, no grey rectangle over it (MK-P8).
      android_ripple={NO_FOCUS_HIGHLIGHT}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={option.label}
      accessibilityState={{ checked: selected, disabled }}
      style={
        stacked
          ? styles.segmentStacked
          : sized
            ? styles.segmentSized
            : styles.segment
      }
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
          {hasSlot ? (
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
          ) : null}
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
  segmentSized: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    paddingVertical: SEGMENT_INSET,
  },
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
