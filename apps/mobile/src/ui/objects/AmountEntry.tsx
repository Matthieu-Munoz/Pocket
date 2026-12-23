// The one amount a sheet asks for (home.md § Testing a purchase), big and in
// the middle with its €, no box: in pencil while it is only tried (_Tester un
// achat_), in ink once it is real (a bill). It shows what the sheet's own
// keys type (`SheetKeypad`); the system's keyboard never comes up. A bank
// balance takes a sign as Comptes' correction does (D15; 09-content §
// Amount field): the _Changer de signe_ key before the figure, the minus
// drawn on it, and TalkBack hears one signed amount.
import {
  type Cents,
  COMPTES_COPY,
  MINUS,
  NBSP,
  spokenMoney,
} from "@pocket/shared";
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
import { CrossFade } from "../system/CrossFade";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { Reveal } from "../system/Reveal";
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
  /** The amount is below zero: the minus is drawn and said. */
  negative?: boolean;
  /** Shows the _Changer de signe_ key (a bank balance). */
  onSign?: () => void;
};

export function AmountEntry({
  label,
  text,
  ink = false,
  errorText,
  supportingText,
  negative = false,
  onSign,
}: AmountEntryProps) {
  const { colors, pocket } = useTheme();
  const { width: window, fontScale } = useWindowDimensions();
  const [room, setRoom] = useState(window - 2 * space[4]);
  const minus = negative ? MINUS : "";
  const digits = minus + typedAmountText(text).replace(`${NBSP}€`, "");
  // The sign key, and the same room after the figure so it stays centred.
  const keyRoom = onSign ? 2 * size.touchTarget : 0;
  const fontSize = entrySize(digits.length, room - keyRoom, fontScale);
  const figure = {
    fontFamily: figureFont(ink ? "real" : "planned", "whole"),
    fontSize,
    lineHeight: Math.ceil((fontSize * ENTRY.lineHeight) / ENTRY.fontSize),
    letterSpacing: ENTRY.letterSpacing,
    fontVariant: ["tabular-nums" as const],
  };
  const color = ink ? pocket.ink : pocket.pencil;
  const below = errorText ?? supportingText ?? null;
  const typed = keypadCents(text);
  const spoken = spokenEntry(
    label,
    typed !== null && negative && typed !== 0 ? -typed : typed,
  );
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

  const line = (
    <CrossFade quiet align="center" value={below ?? ""}>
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
      ) : (
        <View style={styles.below} />
      )}
    </CrossFade>
  );

  return (
    <View
      onLayout={(e) => {
        const { width } = e.nativeEvent.layout;
        if (width > 0) setRoom(width);
      }}
      style={styles.root}
    >
      <View style={styles.signed}>
        {onSign ? (
          <IconButton
            icon="exposure"
            label={COMPTES_COPY.sign}
            onPress={onSign}
            testID="amount-sign"
          />
        ) : null}
        <View accessible accessibilityLabel={spoken} style={styles.line}>
          <Text style={[figure, { color: text ? color : pocket.pencilLine }]}>
            {widenSeparators(digits, figure)}
          </Text>
          <Text style={[figure, { color }]}>€</Text>
        </View>
        {onSign ? <View style={styles.keyRoom} /> : null}
      </View>
      {supportingText === undefined ? (
        <View style={styles.wide}>
          <Reveal open={Boolean(below)}>
            <View style={styles.centered}>{line}</View>
          </Reveal>
        </View>
      ) : (
        // Its room is kept, so that the sheet doesn't move when a word comes.
        line
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: "stretch", alignItems: "center" },
  signed: { flexDirection: "row", alignItems: "center", alignSelf: "stretch" },
  keyRoom: { width: size.touchTarget },
  line: {
    flex: 1,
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
  wide: { alignSelf: "stretch" },
  centered: { alignItems: "center" },
});
