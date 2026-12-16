// The amount field (rebrand spec § Text fields, amount fields): the value
// right-aligned in the amount style (ROND 60, tabular figures), the `€`
// suffix in pencil; the form's main amount at `headlineSmall` size, others
// at `titleLarge`. The field holds text, the form integer cents.
import type { Cents } from "@pocket/shared";
import { type } from "@pocket/tokens";
import { useState } from "react";
import {
  type ReturnKeyTypeOptions,
  StyleSheet,
  Text,
  type TextStyle,
} from "react-native";
import { amountTextStyle } from "../fonts";
import { useTheme } from "../theme";
import {
  type AmountInputOptions,
  amountInputText,
  readAmountInput,
} from "./amount";
import { amountKeyboard } from "./field-colors";
import { TextField } from "./TextField";

export type AmountFieldProps = AmountInputOptions & {
  label: string;
  optional?: boolean;
  /** The amount in cents, or null when empty. */
  value: Cents | null;
  /** Every keystroke: the cents read so far (null while unreadable) and the message to show on save. */
  onChange: (cents: Cents | null, error: string | null) => void;
  /** The form's main amount: `headlineSmall` size instead of `titleLarge`. */
  main?: boolean;
  errorText?: string | null;
  supportingText?: string | null;
  /** Shown in the empty field while it has focus. */
  placeholder?: string;
  /** Shows it without the focus too (setup's _sur 155 €_, S9). */
  placeholderAtRest?: boolean;
  disabled?: boolean;
  returnKeyType?: ReturnKeyTypeOptions;
  onSubmit?: () => void;
  testID?: string;
};

function amountStyle(main: boolean): TextStyle {
  const title = amountTextStyle("title", "real");
  if (!main) return title;
  return {
    ...title,
    fontSize: type.headlineSmall.fontSize,
    lineHeight: type.headlineSmall.lineHeight,
  };
}

export function AmountField({
  label,
  optional,
  value,
  onChange,
  main = false,
  allowZero,
  allowNegative,
  errorText,
  supportingText,
  placeholder,
  placeholderAtRest,
  disabled,
  returnKeyType,
  onSubmit,
  testID,
}: AmountFieldProps) {
  const theme = useTheme();
  const [text, setText] = useState(() => amountInputText(value));
  const [lastValue, setLastValue] = useState(value);
  // A new value from outside (a reset, an undo) replaces the text.
  if (value !== lastValue) {
    setLastValue(value);
    const read = readAmountInput(text, { allowZero, allowNegative });
    if (!("cents" in read) || read.cents !== value)
      setText(amountInputText(value));
  }
  const style = amountStyle(main);

  return (
    <TextField
      label={label}
      optional={optional}
      value={text}
      onChangeText={(next) => {
        setText(next);
        const read = readAmountInput(next, { allowZero, allowNegative });
        const cents = "cents" in read ? read.cents : null;
        setLastValue(cents);
        // An optional amount can be deliberately cleared. Invalid pasted
        // text can also parse as null but must keep its validation message.
        const cleared = optional && next.trim() === "";
        onChange(cents, !cleared && "error" in read ? read.error : null);
      }}
      keyboardType={amountKeyboard(allowNegative === true)}
      returnKeyType={returnKeyType}
      onSubmit={onSubmit}
      errorText={errorText}
      supportingText={supportingText}
      placeholder={placeholder}
      placeholderAtRest={placeholderAtRest}
      disabled={disabled}
      testID={testID}
      inputStyle={[style, styles.amount]}
      suffix={
        // The input says the amount; the € is no TalkBack stop (MP-P3).
        <Text
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[style, styles.euro, { color: theme.pocket.pencil }]}
        >
          €
        </Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  amount: { textAlign: "right" },
  euro: { flexShrink: 0 },
});
