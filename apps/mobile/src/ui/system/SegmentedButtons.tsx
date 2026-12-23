// Pocket's segmented buttons (pocket-controls § Segmented buttons): one
// choice among 2 or 3 (4 or more use radio buttons or a select), a pill row
// with a 1.5dp outlineVariant border; the selected segment on
// primaryContainer, tint only, no check mark, as the locks (FC-11, D16.9;
// dark mode: tonal secondaryContainer, audit P13). TalkBack hears a radio
// group named by `label`. No base: segments select, they don't press.
//
// The 48dp target is layout, not hitSlop: Android drops a touch outside a
// parent's box (and outside any `overflow: "hidden"` one) before it reads a
// child's hitSlop. So the row doesn't clip, each segment is a 48dp tall
// pressable drawing its part of the pill 4dp in, and pressed is a 10% layer
// on that visible face, no ripple, which would fill the whole target (R20,
// `target-layout.ts`).
//
// Selecting (R21, 06-motion § Selected segment; M11): the fill slides to the
// new segment as the dock's pill does (`SlidingTint`), while the label's and
// the icon's colours change on `effects.fast`. Reduced motion: the fills
// cross-fade in place. Keyboard focus (R18): an inset 2dp ring,
// `primary`, or `onPrimaryContainer` on the selected fill, over a 10% focus
// layer.
//
// Fitting (10-accessibility § Text size and zoom: nothing truncated). Each
// label's one-line width and the row's are measured on hidden copies
// (`useSegmentWidths`). Where a label doesn't fit an equal share, the
// segments size to their content (`contentFits`: Add's three types beside
// close on a 360dp screen, G-25). When they don't fit that way either
// (`segmentsFit`), the segments
// stack, as buttons that don't fit at a large font scale do
// (system-components § Dialogs): each a 48dp row of the group's full width,
// its label unclamped, the pill's ends at the top and the bottom. From 130 %
// (`stacksAt`) they stack until measured to fit (Plan's two segments fit a
// row at 200 %); below, they stay a row until measured not to.
import { corner, motion, size, space } from "@pocket/tokens";
import { useEffect, useState } from "react";
import {
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { fadeFor } from "../motion";
import { useTheme } from "../theme";
import type { Theme } from "../theme-map";
import { NO_FOCUS_HIGHLIGHT } from "./FocusRing";
import { haptic } from "./haptics";
import { Icon, type SymbolName } from "./Icon";
import { Pressable } from "./Pressable";
import { SlidingTint, useChosenBox } from "./SlidingTint";
import { StateLayer } from "./StateLayer";
import { contentFits, segmentsFit } from "./segment-fit";
import { segmentFocusRing, segmentLook } from "./selection-look";
import { SEGMENT_INSET } from "./target-layout";
import { useSegmentWidths } from "./useSegmentWidths";

const FILL_FADE = fadeFor(motion.expressive.effectsFast);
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
  // No check mark in the chosen one, the tint says it (FC-11, D16.9).
  const even = segmentsFit(row, widths, icons) !== false;
  // Every label doesn't fit an equal share: sized to their content, they
  // do (G-25).
  const sized = !even && contentFits(row, widths, icons, false) === true;
  const fit = sized || segmentsFit(row, widths, icons);
  const stacked = stacksAt(fontScale) ? fit !== true : fit === false;
  const labelStyle = textStyle("labelLarge");
  const { rect, onBox } = useChosenBox(value);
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
      <SlidingTint
        rect={rect}
        at={value}
        color={segmentLook(true, disabled, theme).fill ?? "transparent"}
        inset={stacked ? 0 : SEGMENT_INSET}
        style={{
          borderRadius: stacked ? STACKED_END : corner.full,
          backgroundColor:
            segmentLook(false, disabled, theme).fill ?? undefined,
        }}
      />
      {options.map((option, i) => (
        <Segment
          key={option.value}
          option={option}
          selected={option.value === value}
          first={i === 0}
          last={i === last}
          stacked={stacked}
          sized={sized}
          disabled={disabled}
          theme={theme}
          fills={rect === null}
          onLayout={onBox(option.value)}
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
  disabled,
  theme,
  fills,
  onLayout,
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
  disabled: boolean;
  theme: Theme;
  /** It draws its own fill: nothing slides under it. */
  fills: boolean;
  onLayout: (e: LayoutChangeEvent) => void;
  onSelect: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const look = segmentLook(selected, disabled, theme);
  const rest = segmentLook(false, disabled, theme);
  const chosen = segmentLook(true, disabled, theme);
  const frame = rest.border ?? undefined;

  const fill = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    fill.value = withSpring(selected ? 1 : 0, FILL_FADE);
  }, [selected, fill]);

  const faceColor = useAnimatedStyle(() => ({
    backgroundColor: fills
      ? interpolateColor(
          fill.value,
          [0, 1],
          [rest.fill ?? "transparent", chosen.fill ?? "transparent"],
        )
      : "transparent",
  }));
  const chosenIcon = useAnimatedStyle(() => ({ opacity: fill.value }));
  const restIcon = useAnimatedStyle(() => ({ opacity: 1 - fill.value }));
  const labelColor = useAnimatedStyle(() => ({
    color: interpolateColor(fill.value, [0, 1], [rest.content, chosen.content]),
  }));
  const radii = stacked
    ? [first ? styles.top : null, last ? styles.bottom : null]
    : [first ? styles.first : null, last ? styles.last : null];

  return (
    <Pressable
      onLayout={onLayout}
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
          {option.icon ? (
            <View style={styles.slot}>
              <Animated.View style={[StyleSheet.absoluteFill, restIcon]}>
                <Icon
                  name={option.icon}
                  size={size.iconInline}
                  color={rest.content}
                />
              </Animated.View>
              <Animated.View style={[StyleSheet.absoluteFill, chosenIcon]}>
                <Icon
                  name={option.icon}
                  size={size.iconInline}
                  color={chosen.content}
                />
              </Animated.View>
            </View>
          ) : null}
          <Animated.Text
            // Stacked, a label has the whole width and is never clamped.
            numberOfLines={stacked ? undefined : 1}
            style={[textStyle("labelLarge"), styles.label, labelColor]}
          >
            {option.label}
          </Animated.Text>
          <StateLayer
            color={look.content}
            pressed={pressed && !disabled}
            focused={focused && !disabled}
          />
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
  slot: {
    width: size.iconInline,
    height: size.iconInline,
    marginRight: space[2],
  },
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
