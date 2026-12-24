import {
  COMPTES_COPY as copy,
  MINUS,
  NARROW_NBSP,
  NBSP,
  parseMoney,
  spokenMoney,
} from "@pocket/shared";
import { corner, size, space, type as typography } from "@pocket/tokens";
import { getStringAsync } from "expo-clipboard";
import { useEffect, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { AmountCatcher } from "../add/AmountCatcher";
import { ADD_COPY } from "../add/copy";
import { typedAmountText } from "../add/keypad-input";
import { heroFamily, KEY_FAMILY, textStyle } from "../fonts";
import { MovingSuffix, useTypedEdit } from "../objects/MovingSuffix";
import { MoneyInText } from "../pocket/MoneyInText";
import { widenSeparators } from "../pocket/MoneyText";
import { createSettler, SETTLE_MS } from "../pocket/result-strip";
import { amountInputText } from "../system/amount";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { sheetWidth } from "../system/keyboard";
import { PressBase } from "../system/PressBase";
import { Reveal } from "../system/Reveal";
import { readTypedAmount } from "../system/typed-amount";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { unseenText } from "../theme-map";
import type { SheetKey } from "./account-sheet-model";

const EURO = `${NBSP}€`;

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

/**
 * The sheet's amount. What a key types or erases moves, as on Add
 * (`controls.amount.type`); the sign alone changes in place. Holding it opens
 * the system's _Coller_ and a real keyboard types in it (`AmountCatcher`): an
 * amount or a sum's total takes its place; anything else leaves the figure,
 * and the line under it says why until the next edit (`refused`, the sheet's:
 * it saves nothing meanwhile).
 */
export function AccountSheetAmount({
  text,
  filled,
  signed,
  refused = null,
  onRefused,
  onKey,
  disabled,
}: Controls & {
  text: string;
  /** Still the amount filled in: a key replaces it. */
  filled?: boolean;
  signed: boolean;
  /** Why what was pasted can't be the amount. */
  refused?: string | null;
  onRefused: (message: string) => void;
}) {
  const theme = useTheme();
  const { pocket } = theme;
  const reduced = useReducedMotion();
  const [typedEdit, settled] = useTypedEdit(text.replace(/^-/, ""), filled);
  // Put there whole, an amount rises by no digit.
  const [pasted, setPasted] = useState<string | null>(null);
  if (pasted !== null && pasted !== text) setPasted(null);
  const edit = pasted === text ? null : typedEdit;
  const onPaste = (copied: string) => {
    if (disabled) return;
    const read = readTypedAmount(copied, {
      allowZero: true,
      allowNegative: signed,
    });
    if ("error" in read) {
      haptic("reject");
      onRefused(read.error);
      return;
    }
    const total = amountInputText(read.cents);
    setPasted(total);
    onKey("clear");
    for (const key of total.replace(/^-/, "")) onKey(key as SheetKey);
    if (total.startsWith("-")) onKey("sign");
  };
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
  const sign = text.startsWith("-") ? MINUS : "";
  // Give up the sign button's matching spacer first. Only the space left
  // caps native font scaling, so a short entry can still grow with the user.
  const signWidth = signed ? size.touchTarget : 0;
  const room = sheetWidth(width) - 2 * space[4] - signWidth - space[2];
  /** An amount's own size, and the space it leaves at its end. */
  function sizeOf(typed: string) {
    const figure = sign + typedAmountText(typed);
    const scale =
      typed.length + (sign ? 1 : 0) > 6
        ? typography.amount.balanceNarrow
        : typography.amount.entry;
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
    return { figure, marginEnd, fontSize, most: limit / fontSize };
  }
  const typed = text.replace(/^-/, "");
  const { marginEnd } = sizeOf(typed);
  const leaving = edit !== null && edit.from.length > edit.to.length;
  const count = edit
    ? Math.max(1, Math.abs(edit.from.length - edit.to.length))
    : 0;
  /** The amount; `over` it, what the last key typed or erased, and only it. */
  function drawn(value: string, over: boolean) {
    const { figure, fontSize, most } = sizeOf(value);
    const color = value ? pocket.ink : pocket.pencil;
    const style = [
      styles.amount,
      {
        color,
        fontSize,
        // Keep the sheet stable while the user is typing quickly.
        lineHeight: typography.amount.entry.lineHeight,
      },
    ];
    const plain = {
      importantForAccessibility: "no" as const,
      maxFontSizeMultiplier: most,
      style,
    };
    // What leaves is over the figure, which is already the new amount.
    if (!edit || (leaving && !over))
      return <MoneyInText {...plain}>{figure}</MoneyInText>;
    const digits = figure.slice(0, -EURO.length);
    const split = leaving && !typed ? 0 : digits.length - count;
    const unseen = { color: unseenText(theme) };
    const [still, moving] = over ? [unseen, { color }] : [{ color }, unseen];
    return (
      <Text {...plain}>
        <Text style={still}>
          {widenSeparators(digits.slice(0, split), style)}
        </Text>
        <Text style={moving}>
          {widenSeparators(digits.slice(split), style)}
        </Text>
        <Text style={still}>{EURO}</Text>
      </Text>
    );
  }
  const row = (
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
        accessibilityActions={[{ name: "paste", label: ADD_COPY.paste }]}
        onAccessibilityAction={async (e) => {
          if (e.nativeEvent.actionName !== "paste") return;
          onPaste(await getStringAsync().catch(() => ""));
        }}
        style={[styles.label, { marginEnd }]}
      >
        {drawn(typed, false)}
        {edit ? (
          <MovingSuffix
            key={typed}
            edit={edit}
            reduced={reduced}
            onSettled={settled}
            style={StyleSheet.absoluteFill}
          >
            {drawn(leaving ? edit.from : typed, true)}
          </MovingSuffix>
        ) : null}
        <AmountCatcher
          onKey={(key) => {
            if (key === "00") return;
            onKey(key);
          }}
          onPaste={onPaste}
        />
      </View>
    </View>
  );
  return (
    <View>
      {row}
      <Reveal open={refused !== null}>
        <Text
          accessibilityLiveRegion="polite"
          style={[
            textStyle("bodyMedium"),
            styles.refused,
            { color: pocket.ink },
          ]}
        >
          {refused}
        </Text>
      </Reveal>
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
  refused: { textAlign: "center" },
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
