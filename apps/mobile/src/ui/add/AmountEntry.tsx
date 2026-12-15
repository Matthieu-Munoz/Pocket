// The amount above the keypad (pocket-components § Amount entry): centered,
// `amount.entry`, no caret. Empty: `0 €` in pencil; a planned prefill in
// pencil; typed: ink, `€` in `onSurfaceVariant`. Shrinks to fit down to 40sp.
// Never red: an error is the message under it. Long-press pastes a copied
// amount. TalkBack hears _Montant : 42 euros 50_, announced once typing
// pauses for 600ms; errors are assertive.
import { type Cents, formatMoney, NBSP, parseMoney } from "@pocket/shared";
import { corner, size, space, type } from "@pocket/tokens";
import { getStringAsync } from "expo-clipboard";
import { useEffect, useRef } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { Icon } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { amountLabel, typedAmountText } from "./keypad-input";

/** The smallest the figure shrinks to (pocket-components § Amount entry, Tokens). */
const MIN_ENTRY_SIZE = 40;
/** A pause in typing this long announces the amount. */
const ANNOUNCE_AFTER_MS = 600;

export type AmountEntryProps = {
  text: string;
  prefill: Cents | null;
  error: string | null;
  /** _Montant maximum : 99 999,99 €_, shown for 3 s the first time. */
  helper: string | null;
  onPaste: (cents: Cents | null) => void;
};

export function AmountEntry({
  text,
  prefill,
  error,
  helper,
  onPaste,
}: AmountEntryProps) {
  const theme = useTheme();
  const label = amountLabel({ text, prefill });
  const pencil = text === "";
  const shown = pencil
    ? formatMoney(prefill ?? 0, { centsMode: "hideZero" })
    : typedAmountText(text);
  const euro = `${NBSP}€`;
  const figure = shown.endsWith(euro) ? shown.slice(0, -euro.length) : shown;

  // Polite: the full amount once typing pauses.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = setTimeout(
      () => AccessibilityInfo.announceForAccessibility(label),
      ANNOUNCE_AFTER_MS,
    );
    return () => clearTimeout(timer);
  }, [label]);

  const entry = type.amount.entry;
  const figureStyle = {
    fontFamily: pencil ? "PocketNum-PencilLarge" : "PocketHero-SemiBold",
    fontSize: entry.fontSize,
    lineHeight: entry.lineHeight,
    fontVariant: ["tabular-nums" as const],
  };

  return (
    <View style={styles.area}>
      <RingPressable
        ring={{ radius: corner.medium }}
        accessibilityRole="text"
        accessibilityLabel={label}
        onLongPress={async () => {
          const copied = await getStringAsync().catch(() => "");
          const cents = parseMoney(copied);
          onPaste(cents !== null && cents > 0 ? cents : null);
        }}
        style={styles.figureRow}
      >
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={MIN_ENTRY_SIZE / entry.fontSize}
          style={[figureStyle, styles.figure]}
        >
          <Text
            style={{ color: pencil ? theme.pocket.pencil : theme.pocket.ink }}
          >
            {widenSeparators(figure, figureStyle)}
          </Text>
          <Text
            style={{
              color: pencil
                ? theme.pocket.pencil
                : theme.colors.onSurfaceVariant,
            }}
          >
            {euro}
          </Text>
        </Text>
      </RingPressable>
      <View style={styles.message}>
        {error ? (
          <View style={styles.errorRow} accessibilityLiveRegion="assertive">
            <Icon
              name="error"
              size={size.iconInline}
              color={theme.colors.error}
            />
            <Text
              style={[textStyle("bodyMedium"), { color: theme.colors.error }]}
            >
              {error}
            </Text>
          </View>
        ) : helper ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[
              textStyle("bodyMedium"),
              { color: theme.colors.onSurfaceVariant },
            ]}
          >
            {helper}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: {
    paddingVertical: space[8],
    paddingHorizontal: space[4],
    alignItems: "center",
  },
  figureRow: { alignSelf: "stretch", alignItems: "center" },
  figure: { textAlign: "center" },
  message: {
    minHeight: textStyle("bodyMedium").lineHeight,
    marginTop: space[2],
  },
  errorRow: { flexDirection: "row", alignItems: "center", gap: space[1] },
});
