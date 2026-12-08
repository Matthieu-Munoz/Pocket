// Pocket's chip (rebrand spec § Chips and segmented buttons): 32dp in a 48dp
// target, `corner.small`, white with a 1.5dp outlineVariant border; selected
// on primaryContainer with a check in place of the leading icon. No base.
// A removable chip ends with its own `close` button.
import { corner, motion, size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { haptic } from "./haptics";
import { Icon } from "./Icon";
import { chipLook } from "./selection-look";

export type ChipProps = {
  label: string;
  /** A filter chip: selected or not. Omit for an action or input chip. */
  selected?: boolean;
  /** An icon or a 24dp avatar before the label (replaced by the check when selected). */
  leading?: ReactNode;
  onPress?: () => void;
  /** An input chip: its trailing `close` removes it. */
  onRemove?: () => void;
  /** The `close` button's content description (09-content § Controls). */
  removeLabel?: string;
  disabled?: boolean;
  testID?: string;
};

export function Chip({
  label,
  selected,
  leading,
  onPress,
  onRemove,
  removeLabel,
  disabled = false,
  testID,
}: ChipProps) {
  const theme = useTheme();
  const look = chipLook(selected === true, disabled, theme);
  const slop = (size.touchTarget - size.chip) / 2;
  const start = selected ? (
    <Icon name="check" size={size.iconInline} color={look.content} />
  ) : (
    leading
  );
  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: look.fill ?? undefined,
          borderColor: look.border ?? undefined,
          borderWidth: look.border ? size.fieldBorder : 0,
        },
      ]}
    >
      <Pressable
        onPress={() => {
          if (selected !== undefined) haptic("segmentTick");
          onPress?.();
        }}
        disabled={disabled || !onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{
          disabled,
          ...(selected !== undefined ? { selected } : null),
        }}
        android_ripple={{
          color: withOpacity(look.content, motion.stateLayer.pressed),
        }}
        hitSlop={{ top: slop, bottom: slop }}
        testID={testID}
        style={[
          styles.main,
          {
            paddingLeft: start ? space[2] : space[4],
            paddingRight: onRemove ? space[2] : space[4],
          },
        ]}
      >
        {start}
        <Text style={[textStyle("labelLarge"), { color: look.content }]}>
          {label}
        </Text>
      </Pressable>
      {onRemove ? (
        <Pressable
          onPress={onRemove}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={removeLabel}
          hitSlop={slop}
          android_ripple={{
            color: withOpacity(look.content, motion.stateLayer.pressed),
            borderless: true,
          }}
          style={styles.remove}
        >
          <Icon name="close" size={size.iconInline} color={look.content} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    minHeight: size.chip,
    borderRadius: corner.small,
    overflow: "hidden",
  },
  main: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    minHeight: size.chip,
  },
  remove: { paddingRight: space[2], paddingLeft: space[1] },
});
