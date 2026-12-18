// The editors' text value in a form row (audit RC9, AS-09; the locks'
// `.pick` input, in a `FieldRow`): `bodyLarge` ink with no box, the
// placeholder in pencil, a 2 dp action line under it while it has the
// focus (`.pick:focus-within`), several lines for _Note_. The row's label
// names it for TalkBack.
import { size, space } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { selectionColor } from "./field-colors";
import { useFieldFocus } from "./field-focus";

export type InlineTextFieldProps = {
  /** The row's label: TalkBack's name for the field. */
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  /** _Note_: grows with its lines. */
  multiline?: boolean;
  maxLength?: number;
  disabled?: boolean;
  testID?: string;
};

export function InlineTextField({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  maxLength,
  disabled = false,
  testID,
}: InlineTextFieldProps) {
  const theme = useTheme();
  const { pocket } = theme;
  const control = useFieldFocus();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      ref={control}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      value={value}
      onChangeText={onChangeText}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      editable={!disabled}
      placeholder={placeholder}
      placeholderTextColor={pocket.pencil}
      maxLength={maxLength}
      multiline={multiline}
      cursorColor={theme.colors.primary}
      selectionColor={selectionColor(theme)}
      selectionHandleColor={theme.colors.primary}
      underlineColorAndroid="transparent"
      testID={testID}
      style={[
        textStyle("bodyLarge"),
        styles.input,
        multiline && styles.multiline,
        {
          color: pocket.ink,
          borderBottomColor: focused ? pocket.action : "transparent",
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  // Grows across the row; stacked (from 130 %) it keeps its own height.
  input: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    minHeight: size.touchTarget,
    padding: 0,
    margin: 0,
    borderBottomWidth: space.half,
  },
  multiline: { paddingVertical: space[2], textAlignVertical: "center" },
});
