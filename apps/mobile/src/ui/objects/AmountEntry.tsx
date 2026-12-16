// The one amount a sheet asks for (home.md § Testing a purchase), big and in
// the middle with its €, no box: in pencil while it is only tried (_Tester un
// achat_), in ink once it is real (a bill). The system's decimal keyboard;
// an amount filled in is selected, so typing replaces it. It reads what is
// typed as `AmountField` does. The focus is a line under the figure.
import type { Cents } from "@pocket/shared";
import { corner, size, space, type } from "@pocket/tokens";
import { useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import { textStyle } from "../fonts";
import { amountKeyboard, selectionColor } from "../system/field-colors";
import { Icon } from "../system/Icon";
import { Pressable } from "../system/Pressable";
import { useAmountText } from "../system/useAmountText";
import { useTheme } from "../theme";

const ENTRY = type.amount.entry;
/** The widest digit of the figure's two fonts, and their €, in em. */
const DIGIT = 0.71;
const SMALLEST = 16;
/** The focus line's height. */
const MARK = 2;

/** The figure's size: `amount.entry`, smaller where `chars` wouldn't fit `room`. */
export function entrySize(
  chars: number,
  room: number,
  fontScale: number,
): number {
  const wide = (chars + 1) * DIGIT * fontScale;
  const fits = Math.floor((room - space[2]) / wide);
  return Math.max(SMALLEST, Math.min(ENTRY.fontSize, fits));
}

export type AmountEntryProps = {
  /** Spoken: the sheet's words already say it to the eye. */
  label: string;
  value: Cents | null;
  /** As `AmountField`'s: the cents read so far, and the message to show on save. */
  onChange: (cents: Cents | null, error: string | null) => void;
  /** The money is real. */
  ink?: boolean;
  errorText?: string | null;
  supportingText?: string | null;
};

export function AmountEntry({
  label,
  value,
  onChange,
  ink = false,
  errorText,
  supportingText,
}: AmountEntryProps) {
  const theme = useTheme();
  const { colors, pocket } = theme;
  const { width: window, fontScale, scale } = useWindowDimensions();
  const [text, onType] = useAmountText(value, onChange);
  const input = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);
  const [room, setRoom] = useState(window - 2 * space[6]);
  const [drawn, setDrawn] = useState<number | null>(null);

  const shown = text || "0";
  const fontSize = entrySize(shown.length, room, fontScale);
  const figure = {
    fontFamily: ink ? "PocketHero-SemiBold" : "PocketHero-Pencil",
    fontSize,
    lineHeight: Math.ceil((fontSize * ENTRY.lineHeight) / ENTRY.fontSize),
    letterSpacing: ENTRY.letterSpacing,
    fontVariant: ["tabular-nums" as const],
  };
  const color = ink ? pocket.ink : pocket.pencil;
  // Room for the next digit, on the side the figure grows to: Android scrolls
  // an input that is a frame late, and cuts its first digit.
  const spare = Math.ceil(fontSize * fontScale);
  const wide = drawn ?? Math.ceil(shown.length * DIGIT * spare);
  const below = errorText ?? supportingText ?? null;

  return (
    <View
      onLayout={(e) => {
        const { width } = e.nativeEvent.layout;
        if (width > 0) setRoom(width);
      }}
      style={styles.root}
    >
      {/* Never seen: how wide the figure is. */}
      <Text
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        onLayout={(e) => setDrawn(Math.ceil(e.nativeEvent.layout.width))}
        style={[figure, styles.measure]}
      >
        {shown}
      </Text>
      <Pressable
        // The input is the stop: this only makes its € a target too.
        accessible={false}
        onPress={() => input.current?.focus()}
        style={styles.entry}
      >
        {/* A new display size: a new input, as `TextField`'s (MK-P7). */}
        <View key={scale} style={styles.line}>
          {/* Empty: our own 0. Android draws a placeholder without the line
              height, so this tall figure sat higher than its € and was cut;
              the input keeps an unseen one, which gives it its baseline. */}
          {text ? null : (
            <Text
              accessible={false}
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none"
              style={[figure, styles.empty, { color: pocket.pencilLine }]}
            >
              0
            </Text>
          )}
          <TextInput
            ref={input}
            value={text}
            onChangeText={onType}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoFocus={focused}
            // Only until it has the focus: React Native selects once more at
            // the next layout, and a digit typed widens the input, so the
            // second digit would replace the first.
            selectTextOnFocus={!focused}
            keyboardType={amountKeyboard(false)}
            returnKeyType="done"
            placeholder="0"
            placeholderTextColor="transparent"
            cursorColor={colors.primary}
            selectionColor={selectionColor(theme)}
            selectionHandleColor={colors.primary}
            underlineColorAndroid="transparent"
            accessibilityLabel={label}
            accessibilityHint={below ?? undefined}
            style={[
              figure,
              styles.input,
              { color, width: wide + spare + MARK, marginLeft: -spare },
            ]}
          />
          <Text
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            style={[figure, { color }]}
          >
            €
          </Text>
        </View>
        <View
          style={[
            styles.mark,
            {
              backgroundColor: errorText
                ? colors.error
                : focused
                  ? colors.primary
                  : "transparent",
            },
          ]}
        />
      </Pressable>
      {below ? (
        <View
          accessibilityLiveRegion={errorText ? "polite" : "none"}
          // The hint says the supporting line already (as `FieldFrame`).
          importantForAccessibility={errorText ? "auto" : "no-hide-descendants"}
          style={styles.below}
        >
          {errorText ? (
            <Icon name="error" size={size.iconInline} color={colors.error} />
          ) : null}
          <Text
            style={[
              textStyle("bodyMedium"),
              styles.belowText,
              { color: errorText ? colors.error : pocket.pencil },
            ]}
          >
            {below}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: "stretch", alignItems: "center", gap: space[1] },
  measure: { position: "absolute", top: 0, left: 0, opacity: 0 },
  entry: { maxWidth: "100%" },
  line: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
    gap: space[2],
  },
  empty: { position: "absolute", top: 0, left: 0 },
  input: {
    minHeight: size.touchTarget,
    margin: 0,
    paddingVertical: 0,
    paddingLeft: 0,
    // The caret after the last digit.
    paddingRight: MARK,
    textAlign: "right",
  },
  mark: { height: MARK, borderRadius: corner.full },
  below: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: space[1],
  },
  belowText: { flexShrink: 1, textAlign: "center" },
});
