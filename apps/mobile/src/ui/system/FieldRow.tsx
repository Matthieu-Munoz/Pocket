// A form row of the locked editors (activité's transaction editor, the line
// editor; the locks' `.pick`; audit RC9, AS-09): a hairline above, the label
// in pencil on a third of the row, the value in `bodyLarge` regular ink, and
// `expand_more` when the row opens a choice (a sheet, a menu). A choice stays
// empty until made: no _Choisir_ placeholder (pocket-controls.md § Selects).
// From 130 % the label sits over the value. The row is one TalkBack stop
// that says both; with `children` the caller draws the value (a field, a
// chip row) in place of `value`.
import { corner, size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import {
  Keyboard,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { Icon } from "./Icon";
import { RingPressable } from "./RingPressable";

/** The label's share of the row, as the inline fields draw it. */
export const FIELD_ROW_LABEL = "33%";

export function FieldRow({
  label,
  value,
  onPress,
  disabled = false,
  accessibilityLabel,
  testID,
  children,
}: {
  label: string;
  /** What is chosen; nothing (no placeholder) until it is. */
  value?: string;
  /** Opens the choice. Without it the row is plain. */
  onPress?: () => void;
  disabled?: boolean;
  /** Default: _Label, value_. */
  accessibilityLabel?: string;
  testID?: string;
  /** The value drawn by the caller instead of `value`. */
  children?: ReactNode;
}) {
  const { pocket } = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const row = [
    styles.row,
    { borderTopColor: pocket.divider },
    stacked && styles.stacked,
  ];
  const content = (
    <>
      <Text
        style={[
          textStyle("bodyLarge"),
          styles.label,
          { color: pocket.pencil, width: stacked ? "100%" : FIELD_ROW_LABEL },
        ]}
      >
        {label}
      </Text>
      {children ?? (
        <Text
          style={[
            textStyle("bodyLarge"),
            { color: pocket.ink },
            stacked ? null : styles.value,
          ]}
        >
          {value ?? ""}
        </Text>
      )}
      {onPress && !stacked ? (
        <Icon name="expand_more" size={size.iconDense} color={pocket.pencil} />
      ) : null}
    </>
  );
  if (!onPress)
    return (
      <View style={row} testID={testID}>
        {content}
      </View>
    );
  return (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? [label, value].filter(Boolean).join(", ")
      }
      accessibilityState={{ disabled }}
      disabled={disabled}
      testID={testID}
      onPress={() => {
        Keyboard.dismiss();
        onPress();
      }}
      style={row}
    >
      {content}
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    minHeight: size.textField,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stacked: {
    flexDirection: "column",
    alignItems: "stretch",
    paddingVertical: space[2],
  },
  label: { paddingEnd: space["1half"] },
  value: { flex: 1 },
});
