// The amount field (rebrand spec § Text fields, amount fields): the value
// right-aligned in the amount style (ROND 60, tabular figures), the `€`
// suffix in pencil; the form's main amount at `headlineSmall` size, others
// at `titleLarge`. The field holds text, the form integer cents. A sum in it
// shows as typed, its total in the supporting line until the field is left.
import { type Cents, formatMoney, MAX_CENTS } from "@pocket/shared";
import { type } from "@pocket/tokens";
import { type Ref, useState } from "react";
import {
  type ReturnKeyTypeOptions,
  StyleSheet,
  Text,
  type TextInputInstance,
  type TextStyle,
} from "react-native";
import { amountTextStyle } from "../fonts";
import { useTheme } from "../theme";
import { type AmountInputOptions, groupedAmountText } from "./amount";
import { amountKeyboard } from "./field-colors";
import { TextField } from "./TextField";
import { useAmountText } from "./useAmountText";
import { useSaidTotal, useSumTotal } from "./useSumTotal";

export type AmountFieldProps = AmountInputOptions & {
  label: string;
  optional?: boolean;
  /** Left empty is an answer too (a balance of 0), with no _(facultatif)_. */
  blank?: boolean;
  /**
   * At the end of a row that shows its name (setup's accounts): the short
   * box, the label only said, `placeholder` at rest too.
   */
  inRow?: boolean;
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
  /** Goes to the next field: the action key is _Suivant_ and the keyboard stays. */
  onNext?: () => void;
  /** Has the focus as it opens: a new object's first empty field only (SY-85). */
  autoFocus?: boolean;
  testID?: string;
  ref?: Ref<TextInputInstance>;
};

function amountStyle(main: boolean, inRow: boolean): TextStyle {
  if (inRow) return amountTextStyle("account", "real");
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
  blank = false,
  inRow = false,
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
  onNext,
  autoFocus,
  testID,
  ref,
}: AmountFieldProps) {
  const theme = useTheme();
  const [text, onType, { refused, settle }] = useAmountText(value, onChange, {
    optional: optional || blank,
    allowZero,
    allowNegative,
  });
  const style = amountStyle(main, inRow);
  // At rest the thousands are grouped, as read-only amounts are (AS-25);
  // typing, the text is as typed.
  const [focused, setFocused] = useState(false);
  const error = refused ?? errorText;
  const sum = useSumTotal(focused ? text : "");
  // Over the maximum there is no total to give, only the message on save.
  const total = error || sum === null || sum > MAX_CENTS ? null : sum;
  useSaidTotal(total);

  return (
    <TextField
      ref={ref}
      label={label}
      optional={optional}
      inRow={inRow}
      value={focused ? text : groupedAmountText(text)}
      onChangeText={onType}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        // Saving, what is typed leaves with the form as it stands.
        if (!disabled) settle();
      }}
      keyboardType={amountKeyboard(allowNegative === true)}
      returnKeyType={returnKeyType}
      onSubmit={onSubmit}
      onNext={onNext}
      autoFocus={autoFocus}
      // Typing replaces the amount, as in the editors' big figure. Android
      // also selects on the next layout: armed only until the field has the
      // focus, so the first digit isn't reselected.
      inputProps={{
        selectTextOnFocus: !focused,
        // Nothing left to erase, so no change of text would say so.
        onKeyPress: (event) => {
          if (refused && text === "" && event.nativeEvent.key === "Backspace")
            onType("");
        },
      }}
      errorText={error}
      supportingText={total === null ? supportingText : formatMoney(total)}
      placeholder={placeholder}
      placeholderAtRest={placeholderAtRest || inRow}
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
