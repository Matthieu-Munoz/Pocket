// The two small buttons Plan needs (system-components § Buttons): the text
// button (`primary` label, 40dp in a 48dp target) and the standard icon button
// (24dp icon, 48dp target). Disabled: content at 38%.
import { corner, motion, size, space } from "@pocket/tokens";
import { Pressable, StyleSheet, Text } from "react-native";
import { textStyle } from "../fonts";
import { Icon, type SymbolName } from "../system/Icon";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

export function TextButton({
  label,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={(size.touchTarget - size.button) / 2}
      android_ripple={{
        color: withOpacity(colors.primary, motion.stateLayer.pressed),
        borderless: false,
      }}
      style={styles.text}
    >
      <Text style={[textStyle("labelLarge"), { color: colors.primary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  enabled = true,
}: {
  icon: SymbolName;
  /** Content description (09-content § Controls). */
  label: string;
  onPress: () => void;
  enabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      android_ripple={{
        color: withOpacity(colors.onSurfaceVariant, motion.stateLayer.pressed),
        borderless: true,
        radius: size.touchTarget / 2,
      }}
      style={[
        styles.icon,
        !enabled && { opacity: motion.stateLayer.disabledContent },
      ]}
    >
      <Icon name={icon} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  text: {
    height: size.button,
    paddingHorizontal: space[3], // M3 text button padding (12)
    borderRadius: corner.full,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },
  icon: {
    width: size.touchTarget,
    height: size.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
});
