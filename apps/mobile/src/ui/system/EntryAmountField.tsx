// The editors' amount (audit RC9, AS-09; the Activité and Plan locks'
// `.amtl`): a large figure typed on the system keyboard, no box, its € at
// the path amount's size beside it. Grouped at rest as read-only amounts
// are; while it has the focus, the text is as typed, so editing in the
// middle of the number works (a grouping space under the caret made a
// backspace do nothing). The lock's 52 steps down for long values and at
// large text (`entryFigure`). Focused, a 3 dp action line under it. The
// input is the one TalkBack stop, named by `label`; the € is not. A sum
// shows as typed, its total under it until the field is left; a paste that is
// no amount leaves the figure, and the same line says why until the next edit.
// One line only: a refused paste, else the form's error, else the total.
import { formatMoney, MAX_CENTS } from "@pocket/shared";
import { size, space, type } from "@pocket/tokens";
import { type ReactNode, useRef, useState } from "react";
import {
  type DimensionValue,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { amountFamily, textStyle } from "../fonts";
import { useTheme } from "../theme";
import { groupedAmountText } from "./amount";
import { CrossFade } from "./CrossFade";
import { ENTRY_ROW, entryFigure } from "./entry-amount";
import { FocusLine } from "./FocusLine";
import { selectionColor } from "./field-colors";
import { useFieldFocus } from "./field-focus";
import { Reveal } from "./Reveal";
import { refusedPaste, settledAmountText, typedEntry } from "./typed-amount";
import { useSaidTotal, useSumTotal } from "./useSumTotal";

export type EntryAmountFieldProps = {
  /** TalkBack's name for the figure (_Montant_). */
  label: string;
  /** The amount as typed: `2400`, `12,5`, no grouping. */
  text: string;
  /** Every keystroke, a point read as the comma, no grouping space. */
  onChangeText: (text: string) => void;
  /** Why what was pasted can't be the amount: said until `onChangeText`. */
  refused?: string | null;
  /** A paste that is no amount: the text stays, and is not to be saved. */
  onRefused: (message: string) => void;
  /** The form's message, in the line under it. */
  error?: string | null;
  disabled?: boolean;
  placeholder?: string;
  /** The row's share when something sits beside it (Plan's steps). */
  maxWidth?: DimensionValue;
  /** What sits beside it, on its row (Plan's steps): the line under opens below both. */
  beside?: ReactNode;
  /** Goes to the next field: the action key is _Suivant_ and the keyboard stays. */
  onNext?: () => void;
  /** Has the focus as it opens: a new object's first empty field only (SY-85). */
  autoFocus?: boolean;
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
  refused = null,
  onRefused,
  error,
  disabled = false,
  placeholder = "0",
  maxWidth = "100%",
  beside,
  onNext,
  autoFocus,
  testID,
}: EntryAmountFieldProps) {
  const theme = useTheme();
  const { pocket } = theme;
  const control = useFieldFocus();
  const { fontScale, width: screen } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  /** The comma there was typed as a point: more digits may make it a group. */
  const dot = useRef(false);
  const sum = useSumTotal(focused ? text : "");
  // What is wrong wins the line; over the maximum there is no total to give.
  const total =
    refused || error || sum === null || sum > MAX_CENTS ? null : sum;
  useSaidTotal(total);
  const wrong = refused ?? error ?? null;
  const below = wrong ?? (total === null ? null : formatMoney(total));
  const shown = focused ? text : groupedAmountText(text);
  const figure = entryFigure(shown || placeholder, { fontScale, screen });
  const onType = (next: string) => {
    const typed = typedEntry(text, next, dot.current);
    const refusal = refusedPaste(text, typed.text);
    if (refusal) {
      onRefused(refusal);
      return;
    }
    dot.current = typed.dot;
    onChangeText(typed.text);
  };
  const row = (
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
        accessibilityHint={below ?? undefined}
        accessibilityState={{ disabled }}
        value={shown}
        keyboardType="decimal-pad"
        editable={!disabled}
        autoFocus={autoFocus}
        returnKeyType={onNext ? "next" : "done"}
        submitBehavior={onNext ? "submit" : "blurAndSubmit"}
        onSubmitEditing={onNext}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          dot.current = false;
          // Saving, what is typed leaves with the page as it stands. After a
          // refused paste too: it isn't edited.
          const settled = settledAmountText(text);
          if (!disabled && !refused && settled !== text) onChangeText(settled);
        }}
        onChangeText={onType}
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
  return (
    <View>
      {beside ? (
        <View style={styles.beside}>
          {row}
          {beside}
        </View>
      ) : (
        row
      )}
      <Reveal open={below !== null}>
        <View
          accessibilityLiveRegion={wrong ? "polite" : "none"}
          importantForAccessibility={wrong ? "auto" : "no-hide-descendants"}
          style={error && !refused ? undefined : styles.below}
        >
          <CrossFade quiet value={below ?? ""}>
            <Text
              style={[
                textStyle("bodyMedium"),
                { color: wrong ? pocket.ink : pocket.pencil },
              ]}
            >
              {below}
            </Text>
          </CrossFade>
        </View>
      </Reveal>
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
  beside: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space["1half"],
    minHeight: space[16],
  },
  below: { paddingTop: space[1] },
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
