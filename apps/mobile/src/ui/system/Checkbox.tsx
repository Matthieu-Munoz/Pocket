// Pocket's checkbox (rebrand spec § Selection controls): an 18dp box with a
// 2dp border, checked = Encre fill with a white check. The whole row toggles.
import { corner, motion, size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { Icon } from "./Icon";
import { checkLook } from "./selection-look";

export type CheckboxProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  supportingText?: string;
  /** A trailing action outside the toggle (an edit icon button). */
  trailing?: ReactNode;
  testID?: string;
};

const BOX = 18;

export function Checkbox({
  label,
  checked,
  onChange,
  disabled = false,
  supportingText,
  trailing,
  testID,
}: CheckboxProps) {
  const theme = useTheme();
  const look = checkLook(checked, disabled, theme);
  const text = disabled
    ? withOpacity(theme.colors.onSurface, motion.stateLayer.disabledContent)
    : theme.colors.onSurface;
  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => onChange(!checked)}
        disabled={disabled}
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityHint={supportingText}
        accessibilityState={{ checked, disabled }}
        android_ripple={{
          color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
        }}
        testID={testID}
        style={styles.toggle}
      >
        <View style={styles.target}>
          <View
            style={[
              styles.box,
              checked
                ? { backgroundColor: look.mark }
                : { borderColor: look.mark, borderWidth: 2 },
            ]}
          >
            {checked ? (
              <Icon name="check" size={BOX - 4} color={look.onMark} />
            ) : null}
          </View>
        </View>
        <View style={styles.text}>
          <Text style={[textStyle("bodyLarge"), { color: text }]}>{label}</Text>
          {supportingText ? (
            <Text
              style={[
                textStyle("bodyMedium"),
                { color: theme.colors.onSurfaceVariant },
              ]}
            >
              {supportingText}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  toggle: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    paddingRight: space[2],
  },
  target: {
    width: size.touchTarget,
    height: size.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  box: {
    width: BOX,
    height: BOX,
    borderRadius: corner.extraSmall / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, paddingVertical: space[2] },
});
