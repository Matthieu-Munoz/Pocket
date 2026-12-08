// Pocket's button (pocket-controls § Buttons): a pill, `size.button` tall in a
// 48dp target, `labelLarge` label, `space.4` padding, a 20dp icon. Primary
// and secondary sit on a press base and press down into it; tonal and text
// don't. The 48dp target is the pressable's own layout, not hitSlop, so a
// wrapper that hugs the button can't shrink it (`target-layout.ts`).
// Loading: the progress indicator takes the icon's place and the label stays;
// without an icon it takes the label's place at the same width (as on web).
import { size } from "@pocket/tokens";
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
import { BUTTON_METRICS, type ButtonVariant, buttonLook } from "./button-look";
import { Icon, type SymbolName } from "./Icon";
import { PressBase } from "./PressBase";
import { BUTTON_TARGET } from "./target-layout";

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
  const progress = (
    <ActivityIndicator size={size.buttonProgress} color={look.content} />
  );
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
      minTarget={BUTTON_TARGET}
      testID={testID}
      style={[fullWidth ? styles.full : styles.hug, style]}
      objectStyle={[
        styles.object,
        {
          backgroundColor: look.container ?? undefined,
          borderColor: look.border ?? undefined,
          borderWidth: look.border ? size.fieldBorder : 0,
        },
      ]}
    >
      <View style={styles.row}>
        {icon ? (
          <View style={styles.icon}>
            {loading ? (
              progress
            ) : (
              <Icon
                name={icon}
                size={BUTTON_METRICS.icon}
                color={look.content}
              />
            )}
          </View>
        ) : null}
        <Text
          style={[
            labelStyle,
            { color: look.content },
            loading && !icon ? styles.hidden : null,
          ]}
        >
          {label}
        </Text>
      </View>
      {loading && !icon ? (
        <View style={styles.progress}>{progress}</View>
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
    paddingHorizontal: BUTTON_METRICS.paddingHorizontal,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: BUTTON_METRICS.gap,
  },
  icon: {
    width: BUTTON_METRICS.icon,
    height: BUTTON_METRICS.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  hidden: { opacity: 0 },
  progress: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});
