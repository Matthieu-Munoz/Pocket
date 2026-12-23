// The editors' amount (audit RC9, AS-09; the Activité and Plan locks'
// `.amtl`): a large figure typed on the system keyboard, no box, its € at
// the path amount's size beside it. Grouped at rest as read-only amounts
// are; while it has the focus, the text is as typed, so editing in the
// middle of the number works (a grouping space under the caret made a
// backspace do nothing). The lock's 52 steps down for long values and at
// large text (`entryFigure`). Focused, a 3 dp action line under it. The
// input is the one TalkBack stop, named by `label`; the € is not.
import { size, space, type } from "@pocket/tokens";
import { useState } from "react";
import {
  type DimensionValue,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { amountFamily } from "../fonts";
import { useTheme } from "../theme";
import { groupedAmountText } from "./amount";
import { ENTRY_ROW, entryFigure, entryInput } from "./entry-amount";
import { FocusLine } from "./FocusLine";
import { selectionColor } from "./field-colors";
import { useFieldFocus } from "./field-focus";

export type EntryAmountFieldProps = {
  /** TalkBack's name for the figure (_Montant_). */
  label: string;
  /** The amount as typed: `2400`, `12,5`, no grouping. */
  text: string;
  /** Every keystroke, a point read as the comma, no grouping space. */
  onChangeText: (text: string) => void;
  /** Said as the hint (the field's message). */
  error?: string | null;
  disabled?: boolean;
  placeholder?: string;
  /** The row's share when something sits beside it (Plan's steps). */
  maxWidth?: DimensionValue;
  testID?: string;
};

const FIGURE = amountFamily("real", true);
const EURO = type.amount.path;
/** The lock's `box-shadow: 0 3px 0 var(--act)`. */
const FOCUS_LINE = space.half + size.hairline;

export function EntryAmountField({
  label,
  text,
  onChangeText,
  error,
  disabled = false,
  placeholder = "0",
  maxWidth = "100%",
  testID,
}: EntryAmountFieldProps) {
  const theme = useTheme();
  const { pocket } = theme;
  const control = useFieldFocus();
  const { fontScale, width: screen } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : groupedAmountText(text);
  const figure = entryFigure(shown || placeholder, { fontScale, screen });
  return (
    <View
      testID="entry-amount"
      style={[
        styles.row,
        {
          maxWidth,
          borderBottomColor: "transparent",
        },
      ]}
    >
      <TextInput
        ref={control}
        accessibilityLabel={label}
        accessibilityHint={error ?? undefined}
        accessibilityState={{ disabled }}
        value={shown}
        keyboardType="decimal-pad"
        editable={!disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChangeText={(next) => onChangeText(entryInput(next))}
        // Android also selects on the next layout: armed only until the
        // field has the focus, so the first digit isn't reselected when
        // the figure resizes.
        selectTextOnFocus={!focused}
        placeholder={placeholder}
        placeholderTextColor={pocket.pencilLine}
        cursorColor={theme.colors.primary}
        selectionColor={selectionColor(theme)}
        selectionHandleColor={theme.colors.primary}
        underlineColorAndroid="transparent"
        testID={testID}
        style={[
          styles.figure,
          {
            fontSize: figure.fontSize,
            lineHeight: figure.lineHeight,
            letterSpacing: figure.letterSpacing,
            color: pocket.ink,
          },
        ]}
      />
      <Text
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[styles.euro, { color: pocket.ink }]}
      >
        €
      </Text>
      {/* Over the row's own transparent border. */}
      <FocusLine
        color={focused ? pocket.action : null}
        height={FOCUS_LINE}
        bottom={-FOCUS_LINE}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    alignSelf: "flex-start",
    flexShrink: 1,
    gap: space[2],
    minHeight: ENTRY_ROW,
    borderBottomWidth: FOCUS_LINE,
  },
  figure: {
    fontFamily: FIGURE,
    flexShrink: 1,
    minWidth: space[8],
    padding: 0,
    margin: 0,
  },
  euro: {
    fontFamily: FIGURE,
    fontSize: EURO.fontSize,
    lineHeight: EURO.lineHeight,
    letterSpacing: 0,
    flexShrink: 0,
  },
});
