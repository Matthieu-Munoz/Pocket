// One amount of money from integer cents (pocket-components § Money): ink for
// real amounts, pencil for planned ones, tabular figures, a spoken label. The
// thousands separator is widened on screen in its own span (separator.ts).
import {
  type Cents,
  type CentsMode,
  formatMoney,
  type SignMode,
} from "@pocket/shared";
import type { ReactNode } from "react";
import { StyleSheet, Text, type TextProps } from "react-native";
import { type AmountKind, amountTextStyle, type MoneyStyle } from "../fonts";
import { useTheme } from "../theme";
import { separatorPieces, separatorSpacing } from "./separator";
import { spokenAmount } from "./spoken";

export type MoneyTextProps = Omit<TextProps, "children"> & {
  cents: Cents;
  /** Real amounts are ink; planned ones pencil. */
  kind: AmountKind;
  /** One of the amount styles from 03-typography. Default `body`. */
  amountStyle?: MoneyStyle;
  /**
   * pocket-components § Money, Sign modes; `cents` is signed as money moves
   * (negative out). `negativeOnly` (default): − below zero. `ledger`: − out,
   * + in. `spending`: out unsigned, in with +. `none`: never signed.
   */
  sign?: SignMode;
  /**
   * pocket-components § Money, Cents modes. Default: `always` for real
   * amounts, `hideZero` for planned ones; `euro` (rounded, no `€`) in the
   * year grid and charts only.
   */
  centsMode?: CentsMode;
  /** A total (`TotalRow`, audit X1): weight 600, the same size. */
  strong?: boolean;
};

export function MoneyText({
  cents,
  kind,
  amountStyle = "body",
  sign = "negativeOnly",
  centsMode,
  strong = false,
  style,
  ...rest
}: MoneyTextProps) {
  const theme = useTheme();
  const mode = centsMode ?? (kind === "planned" ? "hideZero" : "always");
  const own = [
    amountTextStyle(amountStyle, kind, strong),
    { color: kind === "planned" ? theme.pocket.pencil : theme.pocket.ink },
    style,
  ];
  return (
    <Text
      accessibilityLabel={spokenAmount(cents, kind, { sign, centsMode: mode })}
      {...rest}
      style={own}
    >
      {widenSeparators(formatMoney(cents, { sign, centsMode: mode }), own)}
    </Text>
  );
}

/**
 * `text` with each U+202F in a span of its own, letter-spaced to about 0,23
 * em at the size `style` sets (03-typography § Money). Text without one comes
 * back as it is. For money set inside another text (a result sentence).
 */
export function widenSeparators(text: string, style: unknown): ReactNode {
  const pieces = separatorPieces(text);
  if (pieces.length < 2) return text;
  const flat = StyleSheet.flatten(style as TextProps["style"]) ?? {};
  const spacing = {
    letterSpacing: separatorSpacing(
      Number(flat.fontSize ?? 14),
      Number(flat.letterSpacing ?? 0),
    ),
  };
  return pieces.map((piece, i) =>
    piece.widen ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: fixed pieces
      <Text key={i} style={spacing}>
        {piece.text}
      </Text>
    ) : (
      piece.text
    ),
  );
}
