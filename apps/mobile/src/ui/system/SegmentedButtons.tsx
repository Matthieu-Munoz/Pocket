// Pocket's segmented buttons (pocket-controls § Segmented buttons): one
// choice among 2 or 3 (4 or more use radio buttons or a select), a pill row
// with a 1.5dp outlineVariant border; the selected segment on
// primaryContainer with a check. TalkBack hears a radio group named by
// `label`. No base: segments select, they don't press.
//
// The 48dp target is layout, not hitSlop: Android drops a touch outside a
// parent's box (and outside any `overflow: "hidden"` one) before it reads a
// child's hitSlop. So the row doesn't clip, each segment is a 48dp tall
// pressable drawing its part of the pill 4dp in, and the pressed state layer
// replaces the ripple, which would fill the whole target (`target-layout.ts`).
import { corner, motion, size, space } from "@pocket/tokens";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { haptic } from "./haptics";
import { Icon, type SymbolName } from "./Icon";
import { segmentLook } from "./selection-look";
import { SEGMENT_INSET } from "./target-layout";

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
  const frame = segmentLook(false, disabled, theme);
  const last = options.length - 1;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      testID={testID}
      style={styles.row}
    >
      {options.map((option, i) => {
        const selected = option.value === value;
        const look = segmentLook(selected, disabled, theme);
        const icon = selected ? "check" : option.icon;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (selected) return;
              haptic("segmentTick");
              onChange(option.value);
            }}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected, disabled }}
            style={styles.segment}
          >
            {({ pressed }) => (
              <View
                style={[
                  styles.face,
                  {
                    backgroundColor: look.fill ?? undefined,
                    borderColor: frame.border ?? undefined,
                    borderRightWidth: i === last ? size.fieldBorder : 0,
                  },
                  i === 0 ? styles.first : null,
                  i === last ? styles.last : null,
                ]}
              >
                {icon ? (
                  <Icon
                    name={icon}
                    size={size.iconInline}
                    color={look.content}
                  />
                ) : null}
                <Text
                  numberOfLines={1}
                  style={[
                    textStyle("labelLarge"),
                    styles.label,
                    { color: look.content },
                  ]}
                >
                  {option.label}
                </Text>
                {pressed && !disabled ? (
                  <View
                    pointerEvents="none"
                    style={[
                      StyleSheet.absoluteFill,
                      {
                        backgroundColor: withOpacity(
                          look.content,
                          motion.stateLayer.pressed,
                        ),
                      },
                    ]}
                  />
                ) : null}
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // A row that doesn't clip: the segments stretch to the same height.
  row: { flexDirection: "row", alignSelf: "stretch" },
  segment: { flex: 1, paddingVertical: SEGMENT_INSET },
  // Each segment draws its top, bottom and start border: the start border of
  // all but the first is the divider; the last also closes the pill.
  face: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space[2],
    minHeight: size.button,
    paddingHorizontal: space[3],
    borderTopWidth: size.fieldBorder,
    borderBottomWidth: size.fieldBorder,
    borderLeftWidth: size.fieldBorder,
    overflow: "hidden",
  },
  first: {
    borderTopLeftRadius: corner.full,
    borderBottomLeftRadius: corner.full,
  },
  last: {
    borderTopRightRadius: corner.full,
    borderBottomRightRadius: corner.full,
  },
  label: { flexShrink: 1 },
});
