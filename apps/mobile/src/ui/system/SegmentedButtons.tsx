// Pocket's segmented buttons (rebrand spec § Chips and segmented buttons):
// one choice among 2–5, a pill row with a 1.5dp outlineVariant border; the
// selected segment on primaryContainer with a check. TalkBack hears a radio
// group named by `label`. No base: segments select, they don't press.
import { corner, motion, size, space } from "@pocket/tokens";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { haptic } from "./haptics";
import { Icon, type SymbolName } from "./Icon";
import { segmentLook } from "./selection-look";

export type SegmentOption<V extends string> = {
  value: V;
  label: string;
  icon?: SymbolName;
};

export type SegmentedButtonsProps<V extends string> = {
  /** The group's name for TalkBack (_Genre_). */
  label: string;
  options: readonly SegmentOption<V>[];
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
  const slop = (size.touchTarget - size.button) / 2;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      testID={testID}
      style={[
        styles.row,
        {
          borderColor: frame.border ?? undefined,
          borderWidth: size.fieldBorder,
        },
      ]}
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
            hitSlop={{ top: slop, bottom: slop }}
            android_ripple={{
              color: withOpacity(look.content, motion.stateLayer.pressed),
            }}
            style={[
              styles.segment,
              {
                backgroundColor: look.fill ?? undefined,
                borderLeftWidth: i === 0 ? 0 : size.fieldBorder,
                borderLeftColor: frame.border ?? undefined,
              },
            ]}
          >
            {icon ? (
              <Icon name={icon} size={size.iconInline} color={look.content} />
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
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignSelf: "stretch",
    borderRadius: corner.full,
    overflow: "hidden",
  },
  segment: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space[2],
    minHeight: size.button,
    paddingHorizontal: space[3],
  },
  label: { flexShrink: 1 },
});
