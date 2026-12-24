// The editors' text value in a form row (audit RC9, AS-09; the locks'
// `.pick` input, in a `FieldRow`): `bodyLarge` ink with no box, the
// placeholder in pencil, a 2 dp action line under it while it has the
// focus (`.pick:focus-within`; `FocusLine`), several lines for _Note_. The row's label
// names it for TalkBack.
import { size, space } from "@pocket/tokens";
import { type Ref, useImperativeHandle, useRef, useState } from "react";
import {
  StyleSheet,
  TextInput,
  type TextInputInstance,
  View,
} from "react-native";
import { fieldValueStyle } from "../fonts";
import { useTheme } from "../theme";
import { FocusLine } from "./FocusLine";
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
  /** The form's next field (`useFieldChain`): the keyboard says _Suivant_. */
  onNext?: () => void;
  ref?: Ref<TextInputInstance>;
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
  onNext,
  ref,
  testID,
}: InlineTextFieldProps) {
  const theme = useTheme();
  const { pocket } = theme;
  const control = useFieldFocus();
  const input = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => input.current as TextInputInstance, []);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.room}>
      <TextInput
        ref={(el) => {
          input.current = el;
          control?.(el);
        }}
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
        {...(onNext && {
          returnKeyType: "next",
          submitBehavior: "submit",
          onSubmitEditing: onNext,
        })}
        cursorColor={theme.colors.primary}
        selectionColor={selectionColor(theme)}
        selectionHandleColor={theme.colors.primary}
        underlineColorAndroid="transparent"
        testID={testID}
        style={[
          fieldValueStyle(value === ""),
          styles.input,
          multiline && styles.multiline,
          {
            color: pocket.ink,
            borderColor: "transparent",
          },
        ]}
      />
      <FocusLine color={focused ? pocket.action : null} height={space.half} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Grows across the row; stacked (from 130 %) it keeps its own height.
  room: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  input: {
    flexGrow: 1,
    minHeight: size.touchTarget,
    padding: 0,
    margin: 0,
    // The line's room over the text too: on the label's own centre (FX-05).
    borderTopWidth: space.half,
    borderBottomWidth: space.half,
  },
  multiline: { paddingVertical: space[2], textAlignVertical: "center" },
});
