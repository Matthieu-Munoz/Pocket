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
import { type AmountEdit, MovingSuffix } from "../objects/MovingSuffix";
import { widenSeparators } from "../pocket/MoneyText";
import { CrossFade } from "../system/CrossFade";
import { Icon } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { unseenText } from "../theme-map";
import { amountLabel, typedAmountText } from "./keypad-input";

/** The smallest the figure shrinks to (pocket-components § Amount entry, Tokens). */
const MIN_ENTRY_SIZE = 40;
/** A pause in typing this long announces the amount. */
const ANNOUNCE_AFTER_MS = 600;

export type AmountEntryProps = {
  edit: AmountEdit | null;
  onSettled: (edit: AmountEdit) => void;
  reduced: boolean;
  text: string;
  prefill: Cents | null;
  error: string | null;
  /** _Montant maximum : 99 999,99 €_, shown for 3 s the first time. */
  helper: string | null;
  onPaste: (cents: Cents | null) => void;
};

export function AmountEntry({
  edit,
  reduced,
  onSettled,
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

  const unseen = unseenText(theme);
  const entry = type.amount.entry;
  const active = edit && edit.to === text && edit.from !== text ? edit : null;
  const leaving = active && active.from.length > text.length;
  const count = active
    ? Math.max(1, Math.abs(active.from.length - text.length))
    : 0;
  // Both layers shape the entire line, including invisible glyphs and €,
  // so Android applies its usual shrink-to-fit and separator spacing.
  function line(value: string, overlay: boolean) {
    const planned = pencil && !overlay;
    const figureStyle = {
      fontFamily: planned ? "PocketNum-PencilLarge" : "PocketHero-SemiBold",
      fontSize: entry.fontSize,
      lineHeight: entry.lineHeight,
      fontVariant: ["tabular-nums" as const],
    };
    const split =
      overlay && leaving && !text
        ? 0
        : overlay || !leaving
          ? value.length - count
          : value.length;
    return (
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={MIN_ENTRY_SIZE / entry.fontSize}
        style={[figureStyle, styles.figure]}
      >
        <Text
          style={{
            color: overlay
              ? unseen
              : planned
                ? theme.pocket.pencil
                : theme.pocket.ink,
          }}
        >
          {widenSeparators(value.slice(0, split), figureStyle)}
        </Text>
        {split < value.length ? (
          <Text style={{ color: overlay ? theme.pocket.ink : unseen }}>
            {widenSeparators(value.slice(split), figureStyle)}
          </Text>
        ) : null}
        <Text
          style={{
            color: overlay
              ? unseen
              : planned
                ? theme.pocket.pencil
                : theme.colors.onSurfaceVariant,
          }}
        >
          {euro}
        </Text>
      </Text>
    );
  }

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
        {line(figure, false)}
        {active ? (
          <MovingSuffix
            key={text}
            edit={active}
            reduced={reduced}
            onSettled={onSettled}
            style={styles.layer}
          >
            {line(
              leaving
                ? typedAmountText(active.from).slice(0, -euro.length)
                : figure,
              true,
            )}
          </MovingSuffix>
        ) : null}
      </RingPressable>
      <CrossFade
        value={error ?? helper ?? ""}
        align="center"
        quiet
        style={styles.message}
      >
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
      </CrossFade>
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
  layer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  figure: { textAlign: "center" },
  message: {
    minHeight: textStyle("bodyMedium").lineHeight,
    marginTop: space[2],
  },
  errorRow: { flexDirection: "row", alignItems: "center", gap: space[1] },
});
