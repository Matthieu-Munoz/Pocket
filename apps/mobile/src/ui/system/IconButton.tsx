// The standard icon button (pocket-controls § Icon buttons): a 24dp icon in
// a 48dp target, borderless ripple, no base. Disabled: the icon in
// `onSurface` 38 %. Long-press shows its label as a plain tooltip (Android's
// equivalent of the web's hover tooltip).
import { motion, size } from "@pocket/tokens";
import { StyleSheet } from "react-native";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { Icon, type SymbolName } from "./Icon";
import { ICON_PRESS_RETENTION, iconButtonTint } from "./icon-button";
import { RingPressable } from "./RingPressable";
import { usePlainTooltip } from "./Tooltip";

export type IconButtonProps = {
  icon: SymbolName;
  /** Content description and tooltip (09-content § Controls). */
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
  const theme = useTheme();
  const tint = iconButtonTint(theme, disabled, color);
  const { show, tooltip } = usePlainTooltip(label);
  return (
    <RingPressable
      ring={{ radius: size.touchTarget / 2, inside: true }}
      onPress={onPress}
      onLongPress={show}
      pressRetentionOffset={ICON_PRESS_RETENTION}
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
      style={styles.icon}
    >
      {tooltip}
      <Icon name={icon} color={tint} />
    </RingPressable>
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
