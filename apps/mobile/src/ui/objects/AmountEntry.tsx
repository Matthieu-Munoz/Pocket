// The one amount a sheet asks for (home.md § Testing a purchase), big and in
// the middle with its €, no box: in pencil while it is only tried (_Tester un
// achat_), in ink once it is real (a bill). It shows what the sheet's own
// keys type (`SheetKeypad`); the system's keyboard never comes up. A bank
// balance takes a sign as Comptes' correction does (D15; 09-content §
// Amount field): the _Changer de signe_ key before the figure, the minus
// drawn on it, and TalkBack hears one signed amount. Holding it opens the
// system's _Coller_, and a real keyboard types in it (`AmountCatcher`): an
// amount or a sum's total takes its place, anything else leaves the figure and
// says why in the line under it; the sheet saves nothing until the next edit
// (`useSheetAmount`).
import {
  type Cents,
  COMPTES_COPY,
  MINUS,
  NBSP,
  spokenMoney,
} from "@pocket/shared";
import { lock, size, space, type } from "@pocket/tokens";
import { getStringAsync } from "expo-clipboard";
import { useEffect, useRef, useState } from "react";
import {
  type AccessibilityActionEvent,
  AccessibilityInfo,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { AmountCatcher } from "../add/AmountCatcher";
import { ADD_COPY } from "../add/copy";
import {
  type KeypadKey,
  keypadCents,
  readPaste,
  typedAmountText,
} from "../add/keypad-input";
import { textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { amountInputText } from "../system/amount";
import { CrossFade } from "../system/CrossFade";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { Reveal } from "../system/Reveal";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { unseenText } from "../theme-map";
import { MovingSuffix, useTypedEdit } from "./MovingSuffix";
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
  /** Still the amount filled in (`useKeypadAmount`): a key replaces it. */
  filled?: boolean;
  /** The money is real. */
  ink?: boolean;
  errorText?: string | null;
  supportingText?: string | null;
  /** The amount is below zero: the minus is drawn and said. */
  negative?: boolean;
  /** Shows the _Changer de signe_ key (a bank balance). */
  onSign?: () => void;
  /** The sheet's keys (`useSheetAmount`'s `entry`): a paste and a real keyboard type with them. */
  onKey?: (key: KeypadKey) => void;
  /** Why what was pasted can't be the amount: wins the line under it. */
  refused?: string | null;
  onRefused?: (message: string) => void;
};

export function AmountEntry({
  label,
  text,
  filled,
  ink = false,
  errorText,
  supportingText,
  negative = false,
  onSign,
  onKey,
  refused = null,
  onRefused,
}: AmountEntryProps) {
  const theme = useTheme();
  const { colors, pocket } = theme;
  const unseen = unseenText(theme);
  const { width: window, fontScale } = useWindowDimensions();
  const [room, setRoom] = useState(window - 2 * space[4]);
  const reduced = useReducedMotion();
  const [typedEdit, settled] = useTypedEdit(text, filled);
  // Put there whole by a paste, an amount rises by no digit.
  const [pasted, setPasted] = useState<string | null>(null);
  if (pasted !== null && pasted !== text) setPasted(null);
  const edit = pasted === text ? null : typedEdit;
  const onPaste = (copied: string) => {
    if (!onKey) return;
    const read = readPaste(copied, { signed: onSign !== undefined });
    if ("error" in read) {
      haptic("reject");
      onRefused?.(read.error);
      return;
    }
    const cents = keypadCents(read.text) ?? 0;
    const total = amountInputText(Math.abs(cents));
    setPasted(total);
    // Its sign is the pasted one's, whatever the key said before.
    if (onSign && cents < 0 !== negative) onSign();
    // An amount filled in goes with one _Effacer_.
    const erased = filled ? Math.min(1, text.length) : text.length;
    for (let i = 0; i < erased; i++) onKey("back");
    // The comma alone writes the zero before it, and a zero alone.
    if (total === "0") {
      onKey(",");
      onKey("back");
    } else
      for (const key of total.replace(/^0(?=,)/, "")) onKey(key as KeypadKey);
  };
  const leaving = edit !== null && edit.from.length > edit.to.length;
  const count = edit
    ? Math.max(1, Math.abs(edit.from.length - edit.to.length))
    : 0;
  // The sign key, and the same room after the figure so it stays centred.
  const keyRoom = onSign ? 2 * size.touchTarget : 0;
  const color = ink ? pocket.ink : pocket.pencil;
  /** The figure; `over` it, what the last key typed or erased, and only it. */
  const drawn = (value: string, over: boolean) => {
    const digits =
      (negative ? MINUS : "") + typedAmountText(value).replace(`${NBSP}€`, "");
    const fontSize = entrySize(digits.length, room - keyRoom, fontScale);
    const figure = {
      fontFamily: figureFont(ink ? "real" : "planned", "whole"),
      fontSize,
      lineHeight: Math.ceil((fontSize * ENTRY.lineHeight) / ENTRY.fontSize),
      letterSpacing: ENTRY.letterSpacing,
      fontVariant: ["tabular-nums" as const],
    };
    const shown = value ? color : pocket.pencilLine;
    const first = over && leaving && !text ? 0 : digits.length - count;
    // The figure keeps the digits that stay; those that leave are over it.
    const split = over || (edit && !leaving) ? first : digits.length;
    return (
      <>
        <Text style={[figure, { color: over ? unseen : shown }]}>
          {split > 0 ? widenSeparators(digits.slice(0, split), figure) : null}
          {split < digits.length ? (
            <Text style={{ color: over ? shown : unseen }}>
              {widenSeparators(digits.slice(split), figure)}
            </Text>
          ) : null}
        </Text>
        <Text style={[figure, { color: over ? unseen : color }]}>€</Text>
      </>
    );
  };
  const error = refused ?? errorText;
  const below = error ?? supportingText ?? null;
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
          accessibilityLiveRegion={error ? "polite" : "none"}
          style={styles.below}
        >
          {error ? (
            <Icon name="error" size={size.iconInline} color={colors.error} />
          ) : null}
          <Text
            style={[
              textStyle("bodyMedium"),
              styles.belowText,
              { color: error ? colors.error : pocket.pencil },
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
        <View
          accessible
          accessibilityLabel={spoken}
          {...(onKey && {
            accessibilityActions: [{ name: "paste", label: ADD_COPY.paste }],
            onAccessibilityAction: async (e: AccessibilityActionEvent) => {
              if (e.nativeEvent.actionName !== "paste") return;
              onPaste(await getStringAsync().catch(() => ""));
            },
          })}
          style={[styles.line, styles.figure]}
        >
          {drawn(text, false)}
          {edit ? (
            <MovingSuffix
              key={text}
              edit={edit}
              reduced={reduced}
              onSettled={settled}
              style={[StyleSheet.absoluteFill, styles.figure]}
            >
              {drawn(leaving ? edit.from : text, true)}
            </MovingSuffix>
          ) : null}
          {onKey ? <AmountCatcher onKey={onKey} onPaste={onPaste} /> : null}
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
  line: { flex: 1 },
  figure: {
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
