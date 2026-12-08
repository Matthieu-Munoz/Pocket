// One amount of money from integer cents (pocket-components § Money): ink for
// real amounts, pencil for planned ones, tabular figures, a spoken label.
import { type Cents, formatMoney } from "@pocket/shared";
import { Text, type TextProps } from "react-native";
import { type AmountKind, amountTextStyle, type MoneyStyle } from "../fonts";
import { useTheme } from "../theme";
import { spokenAmount } from "./spoken";

export type MoneyTextProps = Omit<TextProps, "children"> & {
  cents: Cents;
  /** Real amounts are ink; planned ones pencil. */
  kind: AmountKind;
  /** One of the amount styles from 03-typography. Default `body`. */
  amountStyle?: MoneyStyle;
};

export function MoneyText({
  cents,
  kind,
  amountStyle = "body",
  style,
  ...rest
}: MoneyTextProps) {
  const theme = useTheme();
  return (
    <Text
      accessibilityLabel={spokenAmount(cents, kind)}
      {...rest}
      style={[
        amountTextStyle(amountStyle, kind),
        { color: kind === "planned" ? theme.pocket.pencil : theme.pocket.ink },
        style,
      ]}
    >
      {formatMoney(cents)}
    </Text>
  );
}
