import {
  COMPTES_COPY as copy,
  MINUS,
  parseMoney,
  spokenMoney,
} from "@pocket/shared";
import { corner, size, space, type as typography } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ADD_COPY } from "../add/copy";
import { typedAmountText } from "../add/keypad-input";
import { createSettler, SETTLE_MS } from "../pocket/result-strip";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { PressBase } from "../system/PressBase";
import { useTheme } from "../theme";
import type { SheetKey } from "./account-sheet-model";

type Controls = {
  onKey: (key: SheetKey) => void;
  disabled: boolean;
};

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
  const number = typedAmountText(text.replace(/^-/, ""));
  const scale =
    text.length > 6 ? typography.amount.balanceNarrow : typography.amount.entry;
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
        style={styles.label}
      >
        <Text
          importantForAccessibility="no"
          adjustsFontSizeToFit
          numberOfLines={1}
          style={[
            styles.amount,
            {
              color: text ? pocket.ink : pocket.pencil,
              fontSize: scale.fontSize,
              lineHeight: scale.lineHeight,
            },
          ]}
        >
          {text.startsWith("-") ? MINUS : ""}
          {number}
        </Text>
      </View>
      {signed ? <View style={styles.spacer} /> : null}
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
    fontFamily: "PocketHero-SemiBold",
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  spacer: { width: size.touchTarget },
  pad: { gap: space[2] },
  row: { flexDirection: "row", gap: space[2] },
  key: { flex: 1 },
  face: {
    height: size.touchTarget - size.pressDepth,
    alignItems: "center",
    justifyContent: "center",
  },
  digit: {
    fontFamily: "PocketKey-Medium",
    fontSize: typography.amount.title.fontSize,
    lineHeight: typography.amount.title.lineHeight,
  },
});
