// A money string already built (`formatMoney`, a view's text, a sentence
// holding amounts) set as text, its thousands separators widened
// (03-typography § Money, audit RC8). Beside `MoneyText`, which builds the
// string from cents: every amount in JSX goes through one of the two, since
// the app fonts draw U+202F at about 0,11 em and _1 120,48 €_ reads
// _1120,48 €_ in a plain Text. TalkBack: give `accessibilityLabel` from the
// cents (`spokenMoney`), never the shown string.
import type { StyleProp, TextProps, TextStyle } from "react-native";
import { Text } from "react-native";
import { widenSeparators } from "./MoneyText";

export type MoneyInTextProps = Omit<TextProps, "children"> & {
  children: string;
  /**
   * The style the separator is sized from, when it isn't `style`: set inside
   * a parent Text, pass the parent's style. Default `style`.
   */
  widenWith?: StyleProp<TextStyle>;
};

export function MoneyInText({
  children,
  style,
  widenWith,
  ...rest
}: MoneyInTextProps) {
  return (
    <Text {...rest} style={style}>
      {widenSeparators(children, widenWith ?? style)}
    </Text>
  );
}
