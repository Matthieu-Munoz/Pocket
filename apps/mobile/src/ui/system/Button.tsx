// Pocket's button (rebrand spec § Buttons): a pill, `size.button` tall in a
// 48dp target, `labelLarge` label. Primary and secondary sit on a press base
// and press down into it; tonal and text don't. While loading, a small native
// progress indicator takes the label's place at the same width.
import { size, space } from "@pocket/tokens";
import {
  ActivityIndicator,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { type ButtonVariant, buttonLook } from "./button-look";
import { Icon, type SymbolName } from "./Icon";
import { PressBase } from "./PressBase";

export type { ButtonVariant };

export type ButtonProps = {
  variant: ButtonVariant;
  label: string;
  icon?: SymbolName;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  /** Full width (Android forms and sheets). Default false. */
  fullWidth?: boolean;
  /** When the visible label isn't enough (_Ajouter une ligne dans Logement_). */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Button({
  variant,
  label,
  icon,
  onPress,
  disabled = false,
  loading = false,
  fullWidth = false,
  accessibilityLabel,
  style,
  testID,
}: ButtonProps) {
  const theme = useTheme();
  const look = buttonLook(variant, theme, disabled);
  const labelStyle = textStyle("labelLarge");
  const padding = variant === "text" ? space[3] : space[6];
  return (
    <PressBase
      variant={variant}
      disabled={disabled}
      onPress={() => {
        if (!loading) onPress();
      }}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ busy: loading }}
      stateLayer={look.stateLayer ?? undefined}
      hitSlop={(size.touchTarget - size.button) / 2}
      testID={testID}
      style={[fullWidth ? styles.full : styles.hug, style]}
      objectStyle={[
        styles.object,
        {
          paddingHorizontal: icon ? padding - space[1] : padding,
          backgroundColor: look.container ?? undefined,
          borderColor: look.border ?? undefined,
          borderWidth: look.border ? size.fieldBorder : 0,
        },
      ]}
    >
      <View style={[styles.row, loading && styles.hidden]}>
        {icon ? (
          <Icon name={icon} size={size.iconInline} color={look.content} />
        ) : null}
        <Text style={[labelStyle, { color: look.content }]}>{label}</Text>
      </View>
      {loading ? (
        <View style={styles.progress}>
          <ActivityIndicator size={size.buttonProgress} color={look.content} />
        </View>
      ) : null}
    </PressBase>
  );
}

const styles = StyleSheet.create({
  full: { alignSelf: "stretch" },
  hug: { alignSelf: "flex-start" },
  object: {
    minHeight: size.button,
    justifyContent: "center",
    alignItems: "center",
  },
  row: { flexDirection: "row", alignItems: "center", gap: space[2] },
  hidden: { opacity: 0 },
  progress: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
});
