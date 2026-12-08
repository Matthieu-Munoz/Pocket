// The standard icon button (system-components § Icon buttons): a 24dp icon
// in a 48dp target, borderless ripple, no base (rebrand spec § Buttons).
// Disabled: the icon at 38 %.
import { motion, size } from "@pocket/tokens";
import { Pressable, StyleSheet } from "react-native";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { Icon, type SymbolName } from "./Icon";

export type IconButtonProps = {
  icon: SymbolName;
  /** Content description (09-content § Controls). */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** The icon's color; `onSurfaceVariant` by default. */
  color?: string;
  testID?: string;
};

export function IconButton({
  icon,
  label,
  onPress,
  disabled = false,
  color,
  testID,
}: IconButtonProps) {
  const { colors } = useTheme();
  const tint = color ?? colors.onSurfaceVariant;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      android_ripple={{
        color: withOpacity(tint, motion.stateLayer.pressed),
        borderless: true,
        radius: size.touchTarget / 2,
      }}
      testID={testID}
      style={[
        styles.icon,
        disabled && { opacity: motion.stateLayer.disabledContent },
      ]}
    >
      <Icon name={icon} color={tint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: size.touchTarget,
    height: size.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
});
