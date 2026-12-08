// Pocket's text field (rebrand spec § Text fields) in React Native: a
// `TextInput` in the shared field anatomy (FieldFrame). The input is named by
// the label, says its error or supporting text as its hint, and the error is
// announced when it appears.
import { type Ref, useImperativeHandle, useRef, useState } from "react";
import {
  type KeyboardTypeOptions,
  type ReturnKeyTypeOptions,
  type StyleProp,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  type TextStyle,
} from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { FieldFrame } from "./FieldFrame";

export type TextFieldProps = {
  label: string;
  /** Adds _(facultatif)_ after the label. */
  optional?: boolean;
  /** Controlled text; omit for an uncontrolled field (`defaultValue`). */
  value?: string;
  defaultValue?: string;
  /** Called with the text as it changes. */
  onChangeText?: (text: string) => void;
  /** Supporting text under the field. */
  supportingText?: string | null;
  /** Error text under the field; puts the field in its error state. */
  errorText?: string | null;
  /** `polite` by default; `assertive` only where an error must interrupt. */
  errorLiveRegion?: "polite" | "assertive";
  keyboardType?: KeyboardTypeOptions;
  /** The IME action key (_Terminé_, _OK_…). Default `done`. */
  returnKeyType?: ReturnKeyTypeOptions;
  /** The IME action key was pressed. */
  onSubmit?: (text: string) => void;
  readOnly?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  /** A hint inside the empty field; never instead of the label. */
  placeholder?: string;
  maxLength?: number;
  testID?: string;
  ref?: Ref<TextInputInstance>;
  // The field family's own options (AmountField, SearchField, NotesField).
  /** @internal */
  inputStyle?: StyleProp<TextStyle>;
  /** @internal */
  leading?: React.ReactNode;
  /** @internal */
  trailing?: React.ReactNode;
  /** @internal */
  shape?: "field" | "pill";
  /** @internal */
  hideLabel?: boolean;
  /** @internal */
  multiline?: boolean;
  /** @internal */
  minHeight?: number;
  /** @internal */
  inputProps?: Omit<TextInputProps, "style">;
  /** @internal */
  onBlur?: () => void;
};

export function TextField({
  label,
  optional,
  value,
  defaultValue,
  onChangeText,
  supportingText,
  errorText,
  errorLiveRegion,
  keyboardType,
  returnKeyType = "done",
  onSubmit,
  readOnly = false,
  disabled = false,
  autoFocus = false,
  placeholder,
  maxLength,
  testID,
  ref,
  inputStyle,
  leading,
  trailing,
  shape,
  hideLabel,
  multiline = false,
  minHeight,
  inputProps,
  onBlur,
}: TextFieldProps) {
  const theme = useTheme();
  const input = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => input.current as TextInputInstance, []);
  const [focused, setFocused] = useState(false);
  const error = Boolean(errorText);
  const body = textStyle("bodyLarge");

  return (
    <FieldFrame
      label={label}
      optional={optional}
      hideLabel={hideLabel}
      supportingText={supportingText}
      errorText={errorText}
      errorLiveRegion={errorLiveRegion}
      shape={shape}
      leading={leading}
      minHeight={minHeight}
      alignTop={multiline}
      focused={focused}
      error={error}
      disabled={disabled}
      trailing={trailing}
    >
      {(c) => (
        <TextInput
          ref={input}
          {...inputProps}
          value={value}
          defaultValue={defaultValue}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          onSubmitEditing={(e) => onSubmit?.(e.nativeEvent.text)}
          submitBehavior={multiline ? "newline" : "blurAndSubmit"}
          keyboardType={keyboardType}
          returnKeyType={multiline ? undefined : returnKeyType}
          editable={!readOnly && !disabled}
          autoFocus={autoFocus}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.onSurfaceVariant}
          maxLength={maxLength}
          multiline={multiline}
          cursorColor={error ? theme.colors.error : theme.colors.primary}
          selectionColor={theme.pocket.focusHalo}
          selectionHandleColor={theme.colors.primary}
          underlineColorAndroid="transparent"
          accessibilityLabel={label}
          accessibilityHint={errorText ?? supportingText ?? undefined}
          accessibilityState={{ disabled }}
          testID={testID}
          style={[
            body,
            styles.input,
            multiline && styles.multiline,
            { color: c.text },
            inputStyle,
          ]}
        />
      )}
    </FieldFrame>
  );
}

const styles = StyleSheet.create({
  input: { paddingVertical: 12, paddingHorizontal: 0, margin: 0 },
  multiline: { textAlignVertical: "top" },
});
