// The figure in Plan's, À venir's and Activité's pockets (03-typography §
// Object type scale: `amount.pocketFigure`, 52 / 58, cents 28; Home's figure
// is `FigureButton`). The euros' thousands gap is widened as everywhere
// (03-typography § Money); the whole figure shrinks to its one line.
import { type Cents, formatMoney, type SignMode } from "@pocket/shared";
import { Text } from "react-native";
import type { AmountKind } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { spokenAmount } from "../pocket/spoken";
import { pocketFigureStyle } from "./object-type";
import { usePocketInk } from "./tone";

export type PocketFigureProps = {
  /** What the figure shows now (a count-up passes each step). */
  cents: Cents;
  /** A planned figure is pencil: slanted, at its weight. */
  kind: AmountKind;
  /** Default: the pocket's ink for the month shown. */
  color?: string;
  sign?: SignMode;
  /** Default: the amount in words. A count-up says where it ends. */
  accessibilityLabel?: string;
};

export function PocketFigure({
  cents,
  kind,
  color,
  sign = "negativeOnly",
  accessibilityLabel,
}: PocketFigureProps) {
  const ink = usePocketInk();
  const text = formatMoney(cents, { sign, centsMode: "always" });
  const comma = text.lastIndexOf(",");
  const whole = comma < 0 ? text : text.slice(0, comma);
  const rest = comma < 0 ? "" : text.slice(comma);
  const style = pocketFigureStyle(kind, "whole");
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      accessibilityLabel={
        accessibilityLabel ??
        spokenAmount(cents, kind, { sign, centsMode: "always" })
      }
      style={[style, { color: color ?? ink.content }]}
    >
      {widenSeparators(whole, style)}
      {rest ? (
        <Text style={pocketFigureStyle(kind, "cents")}>{rest}</Text>
      ) : null}
    </Text>
  );
}
