// The one amount a sheet asks for (home.md § Testing a purchase), big and in
// the middle with its €, no box: in pencil while it is only tried (_Tester un
// achat_), in ink once it is real (a bill). It shows what the sheet's own
// keys type (`SheetKeypad`); the system's keyboard never comes up.
import { type Cents, NBSP, spokenMoney } from "@pocket/shared";
import { lock, size, space, type } from "@pocket/tokens";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { keypadCents, typedAmountText } from "../add/keypad-input";
import { textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { Icon } from "../system/Icon";
import { useTheme } from "../theme";
import { figureFont } from "./object-type";

/** `amount.entrySheet`: 54 / 64, the € at the digits' size. */
const ENTRY = type.amount.entrySheet;
/** The widest digit of the figure's two fonts, and their €, in em. */
const DIGIT = lock.ratio.digit;
const SMALLEST = lock.size.amountMin;
/** A pause in typing this long announces the amount, as on Add. */
const ANNOUNCE_AFTER_MS = 600;

/** The figure's size: smaller where `chars` wouldn't fit `room`. */
export function entrySize(
  chars: number,
  room: number,
  fontScale: number,
): number {
  const wide = (chars + 1) * DIGIT * fontScale;
  const fits = Math.floor((room - space[2]) / wide);
  return Math.max(SMALLEST, Math.min(ENTRY.fontSize, fits));
}

/** _Montant de la facture : 71 euros 20_. */
function spokenEntry(label: string, cents: Cents | null): string {
  return `${label}${NBSP}: ${cents === null ? "aucun" : spokenMoney(cents)}`;
}

export type AmountEntryProps = {
  /** Spoken: the sheet's words already say it to the eye. */
  label: string;
  /** As typed (`useKeypadAmount`): _71,2_. */
  text: string;
  /** The money is real. */
  ink?: boolean;
  errorText?: string | null;
  supportingText?: string | null;
};

export function AmountEntry({
  label,
  text,
  ink = false,
  errorText,
  supportingText,
}: AmountEntryProps) {
  const { colors, pocket } = useTheme();
  const { width: window, fontScale } = useWindowDimensions();
  const [room, setRoom] = useState(window - 2 * space[4]);
  const digits = typedAmountText(text).replace(`${NBSP}€`, "");
  const fontSize = entrySize(digits.length, room, fontScale);
  const figure = {
    fontFamily: figureFont(ink ? "real" : "planned", "whole"),
    fontSize,
    lineHeight: Math.ceil((fontSize * ENTRY.lineHeight) / ENTRY.fontSize),
    letterSpacing: ENTRY.letterSpacing,
    fontVariant: ["tabular-nums" as const],
  };
  const color = ink ? pocket.ink : pocket.pencil;
  const below = errorText ?? supportingText ?? null;
  const spoken = spokenEntry(label, keypadCents(text));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = setTimeout(
      () => AccessibilityInfo.announceForAccessibility(spoken),
      ANNOUNCE_AFTER_MS,
    );
    return () => clearTimeout(timer);
  }, [spoken]);

  return (
    <View
      onLayout={(e) => {
        const { width } = e.nativeEvent.layout;
        if (width > 0) setRoom(width);
      }}
      style={styles.root}
    >
      <View accessible accessibilityLabel={spoken} style={styles.line}>
        <Text style={[figure, { color: text ? color : pocket.pencilLine }]}>
          {widenSeparators(digits, figure)}
        </Text>
        <Text style={[figure, { color }]}>€</Text>
      </View>
      {below ? (
        <View
          accessible
          accessibilityLiveRegion={errorText ? "polite" : "none"}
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
            {widenSeparators(below, [
              textStyle("bodyMedium"),
              styles.belowText,
            ])}
          </Text>
        </View>
      ) : supportingText === null ? (
        // Kept, so that the sheet doesn't move when a word comes.
        <View style={styles.below} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: "stretch", alignItems: "center" },
  line: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
    gap: space[2],
  },
  below: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: space[1],
    minHeight: space[5],
  },
  belowText: { flexShrink: 1, textAlign: "center" },
});
