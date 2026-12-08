// Pocket's text field (rebrand spec § Text fields) in React Native: a
// `TextInput` in the shared field anatomy (FieldFrame). The input is named by
// the label, says its error or supporting text as its hint, and the error is
// announced when it appears. A password field masks its text, keeps the
// autofill hints (`current-password`), and its show/hide toggle keeps the
// text and the caret.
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
import { COPY } from "../copy";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { FieldFrame } from "./FieldFrame";
import { IconButton } from "./IconButton";
import { passwordInputProps } from "./password";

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
  /** `assertive` on login (as before the rebrand); `polite` elsewhere. */
  errorLiveRegion?: "polite" | "assertive";
  /** A password field: masked, with the show/hide toggle and the autofill hints. */
  password?: boolean;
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
  password = false,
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
  const [visible, setVisible] = useState(false);
  // Where the caret was, so showing or hiding the password keeps it.
  const selection = useRef({ start: 0, end: 0 });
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
      trailing={
        password ? (
          <IconButton
            icon={visible ? "visibility_off" : "visibility"}
            label={visible ? COPY.login.hidePassword : COPY.login.showPassword}
            onPress={() => {
              const { start, end } = selection.current;
              setVisible((v) => !v);
              // The mask change resets the caret: put it back once applied.
              requestAnimationFrame(() =>
                input.current?.setSelection(start, end),
              );
            }}
            disabled={disabled}
          />
        ) : (
          trailing
        )
      }
    >
      {(c) => (
        <TextInput
          ref={input}
          {...inputProps}
          {...(password ? passwordInputProps(visible) : null)}
          value={value}
          defaultValue={defaultValue}
          onChangeText={onChangeText}
          onSelectionChange={(e) => {
            selection.current = e.nativeEvent.selection;
            inputProps?.onSelectionChange?.(e);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          onSubmitEditing={(e) => onSubmit?.(e.nativeEvent.text)}
          submitBehavior={multiline ? "newline" : "blurAndSubmit"}
          keyboardType={password ? undefined : keyboardType}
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
