import {
  COMPTES_COPY as copy,
  MINUS,
  NARROW_NBSP,
  NBSP,
  parseMoney,
  spokenMoney,
} from "@pocket/shared";
import { corner, size, space, type as typography } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { ADD_COPY } from "../add/copy";
import { typedAmountText } from "../add/keypad-input";
import { heroFamily, KEY_FAMILY } from "../fonts";
import { MoneyInText } from "../pocket/MoneyInText";
import { createSettler, SETTLE_MS } from "../pocket/result-strip";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { sheetWidth } from "../system/keyboard";
import { PressBase } from "../system/PressBase";
import { useTheme } from "../theme";
import type { SheetKey } from "./account-sheet-model";

type Controls = {
  onKey: (key: SheetKey) => void;
  disabled: boolean;
};

// PocketHero-SemiBold with tabular digits, rounded up in em. Minus, €
// and every digit share one advance. Leave space for Android pixel rounding.
function amountEm(figure: string) {
  let em = 0;
  for (const glyph of figure) {
    if (glyph === NARROW_NBSP) em += 0.12;
    else if (glyph === NBSP) em += 0.22;
    else if (glyph === ",") em += 0.38;
    else em += 0.75;
  }
  return em;
}

export function AccountSheetAmount({
  text,
  signed,
  onKey,
  disabled,
}: Controls & { text: string; signed: boolean }) {
  const { pocket } = useTheme();
  const cents = parseMoney(text);
  const spoken =
    cents === null
      ? ADD_COPY.amountNone
      : ADD_COPY.amountSpoken(spokenMoney(cents));
  const [label, setLabel] = useState(spoken);
  useEffect(() => {
    const speech = createSettler<string>(SETTLE_MS, setLabel);
    speech.push(spoken);
    return speech.cancel;
  }, [spoken]);
  const { width, fontScale } = useWindowDimensions();
  const figure =
    (text.startsWith("-") ? MINUS : "") +
    typedAmountText(text.replace(/^-/, ""));
  const scale =
    text.length > 6 ? typography.amount.balanceNarrow : typography.amount.entry;
  // Give up the sign button's matching spacer first. Only the space left
  // caps native font scaling, so a short entry can still grow with the user.
  const signWidth = signed ? size.touchTarget : 0;
  const room = sheetWidth(width) - 2 * space[4] - signWidth - space[2];
  const em = amountEm(figure);
  const marginEnd = Math.max(
    0,
    Math.min(signWidth, room - Math.ceil(em * scale.fontSize * fontScale)),
  );
  const limit = Math.max(
    typography.amount.title.fontSize,
    Math.floor((room - marginEnd) / em),
  );
  const fontSize = Math.min(scale.fontSize, limit);
  return (
    <View style={styles.figureRow}>
      {signed ? (
        <IconButton
          icon="exposure"
          label={copy.sign}
          disabled={disabled}
          onPress={() => onKey("sign")}
        />
      ) : null}
      <View
        accessible
        accessibilityLabel={label}
        accessibilityLiveRegion="polite"
        style={[styles.label, { marginEnd }]}
      >
        <MoneyInText
          importantForAccessibility="no"
          maxFontSizeMultiplier={limit / fontSize}
          style={[
            styles.amount,
            {
              color: text ? pocket.ink : pocket.pencil,
              fontSize,
              // Keep the sheet stable while the user is typing quickly.
              lineHeight: typography.amount.entry.lineHeight,
            },
          ]}
        >
          {figure}
        </MoneyInText>
      </View>
    </View>
  );
}

const rows = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  [",", "0", "back"],
] as const;

/** The sheet has three columns and its own action above the keypad. Use
 * Pocket's scroll-aware keys, including cancellation and reduced motion. */
export function AccountSheetKeys({ onKey, disabled }: Controls) {
  const { colors, pocket } = useTheme();
  return (
    <View style={styles.pad}>
      {rows.map((row) => (
        <View style={styles.row} key={row[0]}>
          {row.map((key) => (
            <PressBase
              key={key}
              variant="key"
              radius={corner.medium}
              style={styles.key}
              minTarget={size.touchTarget}
              disabled={disabled}
              objectStyle={[styles.face, { backgroundColor: pocket.field }]}
              stateLayer={colors.onSurface}
              accessibilityLabel={
                key === "back" ? copy.erase : key === "," ? copy.comma : key
              }
              accessibilityHint={
                key === "back" ? ADD_COPY.keys.clear : undefined
              }
              onPress={() => onKey(key)}
              onLongPress={key === "back" ? () => onKey("clear") : undefined}
            >
              {key === "back" ? (
                <Icon name="backspace" color={colors.onSurface} />
              ) : (
                <Text
                  style={[styles.digit, { color: colors.onSurface }]}
                  allowFontScaling={false}
                >
                  {key}
                </Text>
              )}
            </PressBase>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  figureRow: { flexDirection: "row", alignItems: "center" },
  label: { flex: 1 },
  amount: {
    fontFamily: heroFamily("real"),
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  pad: { gap: space[2] },
  row: { flexDirection: "row", gap: space[2] },
  key: { flex: 1 },
  face: {
    height: size.touchTarget - size.pressDepth,
    alignItems: "center",
    justifyContent: "center",
  },
  digit: {
    fontFamily: KEY_FAMILY,
    fontSize: typography.amount.title.fontSize,
    lineHeight: typography.amount.title.lineHeight,
  },
});
