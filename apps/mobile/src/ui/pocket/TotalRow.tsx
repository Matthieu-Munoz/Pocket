// A total and what it sums, told apart at a glance (pocket-components § Total
// row; visual hierarchy audit X1, X2): the label `titleSmall`, the amount
// `amount.body` at weight 600, ink or pencil as the rows it sums, the last
// thing in the row. A chevron or an avatar goes before it, a menu on a long
// press: never a control after the amount. It fills the row it is put in;
// the row gives the padding that sets it on its lines' amount column. From
// 130 % text the amount goes under the label, as its lines' do.
import type { Cents, CentsMode, SignMode } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { type AmountKind, textStyle } from "../fonts";
import { useTheme } from "../theme";
import { MoneyText } from "./MoneyText";

export function TotalRow({
  label,
  cents,
  kind,
  sign,
  centsMode,
}: {
  label: string;
  cents: Cents;
  /** As the rows it sums: real ones ink, planned ones pencil. */
  kind: AmountKind;
  sign?: SignMode;
  centsMode?: CentsMode;
}) {
  const { colors } = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  return (
    <View style={stacked ? styles.stacked : styles.row}>
      <Text
        style={[
          textStyle("titleSmall"),
          // In the column the label sizes from its lines, not from flex.
          stacked ? null : styles.label,
          { color: colors.onSurface },
        ]}
      >
        {label}
      </Text>
      <MoneyText
        cents={cents}
        kind={kind}
        amountStyle="body"
        strong
        sign={sign}
        centsMode={centsMode}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flex: 1,
    flexDirection: "row",
    alignItems: "baseline",
    gap: space[4],
  },
  label: { flex: 1 },
  // space.2 above and below, clear of the container's edge once the two
  // lines outgrow the row.
  stacked: {
    flex: 1,
    flexDirection: "column",
    alignItems: "flex-start",
    paddingVertical: space[2],
  },
});
