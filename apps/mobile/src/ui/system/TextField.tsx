// Pocket's text field (pocket-controls § Text field family) in React Native:
// a `TextInput` in the shared field anatomy (FieldFrame). The input is named
// by the label, says its error or supporting text as its hint, and the error
// is announced when it appears. The caret is always primary; the placeholder
// shows only while the field is empty and focused (the search pill and a
// field with `placeholderAtRest` excepted);
// multi-line notes grow to 4 lines, then scroll.

import { size, space } from "@pocket/tokens";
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
  useWindowDimensions,
  View,
} from "react-native";
import { fieldValueStyle } from "../fonts";
import { useTheme } from "../theme";
import { FieldFrame } from "./FieldFrame";
import {
  FIELD_INPUT_PADDING,
  inputTextStyle,
  notesMaxHeight,
  selectionColor,
  showPlaceholder,
} from "./field-colors";
import { useFieldFocus } from "./field-focus";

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
  /** The IME action key (_Terminé_, _OK_…). Default `done`, `next` with `onNext`. */
  returnKeyType?: ReturnKeyTypeOptions;
  /** The IME action key was pressed. */
  onSubmit?: (text: string) => void;
  /** Goes to the next field: the action key is _Suivant_ and the keyboard stays. */
  onNext?: () => void;
  readOnly?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  /** A hint inside the empty field; never instead of the label. */
  placeholder?: string;
  /** Shows it while the field is empty without the focus too (setup's plans, S9). */
  placeholderAtRest?: boolean;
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
  /** @internal After the value, on its baseline (the amount's €). */
  suffix?: React.ReactNode;
  /** @internal */
  shape?: "field" | "pill";
  /** @internal */
  hideLabel?: boolean;
  /** @internal At the end of a row that shows its name (`FieldFrame`). */
  inRow?: boolean;
  /** @internal */
  multiline?: boolean;
  /** @internal */
  minHeight?: number;
  /** @internal */
  inputProps?: Omit<TextInputProps, "style">;
  /** @internal */
  onBlur?: () => void;
  onFocus?: () => void;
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
  onNext,
  returnKeyType = onNext ? "next" : "done",
  onSubmit,
  readOnly = false,
  disabled = false,
  autoFocus = false,
  placeholder,
  placeholderAtRest,
  maxLength,
  testID,
  ref,
  inputStyle,
  leading,
  trailing,
  suffix,
  shape,
  hideLabel,
  inRow = false,
  multiline = false,
  minHeight,
  inputProps,
  onBlur,
  onFocus,
}: TextFieldProps) {
  const theme = useTheme();
  const input = useRef<TextInputInstance>(null);
  const focusTarget = useFieldFocus();
  useImperativeHandle(ref, () => input.current as TextInputInstance, []);
  const { fontScale, scale } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  // What an uncontrolled field holds, for the placeholder rule.
  const [typed, setTyped] = useState(defaultValue ?? "");
  const empty = (value ?? typed) === "";
  const hint = showPlaceholder({
    focused,
    empty,
    search: hideLabel === true,
    atRest: placeholderAtRest,
  })
    ? placeholder
    : undefined;
  const error = Boolean(errorText);
  const body = inputTextStyle(
    // A search is a hint to type over, not a form's value.
    fieldValueStyle(empty || hideLabel === true),
    multiline,
  );

  return (
    <FieldFrame
      label={label}
      optional={optional}
      hideLabel={hideLabel}
      inRow={inRow}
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
      {(c) => {
        const field = (
          <TextInput
            ref={(el) => {
              input.current = el;
              focusTarget?.(el);
            }}
            {...inputProps}
            value={value}
            defaultValue={defaultValue}
            onChangeText={(next) => {
              setTyped(next);
              onChangeText?.(next);
            }}
            onFocus={() => {
              setFocused(true);
              onFocus?.();
            }}
            onBlur={() => {
              setFocused(false);
              onBlur?.();
            }}
            onSubmitEditing={(e) => {
              onSubmit?.(e.nativeEvent.text);
              onNext?.();
            }}
            submitBehavior={
              multiline ? "newline" : onNext ? "submit" : "blurAndSubmit"
            }
            keyboardType={keyboardType}
            returnKeyType={multiline ? undefined : returnKeyType}
            editable={!readOnly && !disabled}
            autoFocus={autoFocus || (suffix !== undefined && focused)}
            placeholder={hint}
            placeholderTextColor={theme.colors.onSurfaceVariant}
            maxLength={maxLength}
            multiline={multiline}
            cursorColor={theme.colors.primary}
            selectionColor={selectionColor(theme)}
            selectionHandleColor={theme.colors.primary}
            underlineColorAndroid="transparent"
            accessibilityLabel={label}
            accessibilityHint={errorText ?? supportingText ?? undefined}
            accessibilityState={{ disabled }}
            testID={testID}
            style={[
              body,
              styles.input,
              multiline && [
                styles.multiline,
                { maxHeight: notesMaxHeight(fontScale) },
              ],
              { color: c.text },
              inputStyle,
              suffix ? styles.beforeSuffix : null,
              inRow && styles.inputInRow,
            ]}
          />
        );
        if (!suffix) return field;
        // The suffix shares the input's row and baseline: centred beside it
        // in the box, the € sat below the amount's baseline (MP-P3). A new row
        // for a new display size (MK-P7): Android's text box keeps its
        // metrics in the old density's pixels, the figure off the €'s
        // baseline; an input that had focus takes it back.
        return (
          <View
            key={scale}
            style={[styles.suffixRow, inRow && styles.suffixInRow]}
          >
            {field}
            {suffix}
          </View>
        );
      }}
    </FieldFrame>
  );
}

const styles = StyleSheet.create({
  // The input is the field's touch target: 48dp at least (Scanner; a
  // single line measured 45dp).
  input: {
    minHeight: size.touchTarget,
    paddingVertical: FIELD_INPUT_PADDING,
    paddingHorizontal: 0,
    margin: 0,
  },
  multiline: { textAlignVertical: "top" },
  suffixRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space[2],
  },
  // The row is the touch target: a press anywhere at its end focuses it.
  inputInRow: { minHeight: 0, paddingVertical: space[2] },
  suffixInRow: { gap: space[1] },
  beforeSuffix: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
