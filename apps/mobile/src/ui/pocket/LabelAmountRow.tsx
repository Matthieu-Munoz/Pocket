// A label and its real amount: _Solde dans Pocket_ (Corriger le solde, the
// check-in), _Reste à dépenser en décembre_. Side by side; from 130 % text
// (`stacksAt`) the amount goes under the label, so neither is cut
// (10-accessibility § Text size and zoom; G-9).
import type { Cents, SignMode } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { MoneyText } from "./MoneyText";

export function LabelAmountRow({
  label,
  cents,
  sign,
  spoken,
  textRole = "bodyLarge",
}: {
  label: string;
  cents: Cents;
  sign?: SignMode;
  /** The row's one spoken label; none inside a block that says it. */
  spoken?: string;
  /** The label's type role. */
  textRole?: "bodyLarge" | "bodyMedium";
}) {
  const { colors } = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  return (
    <View
      accessible={spoken === undefined ? undefined : true}
      accessibilityLabel={spoken}
      style={stacked ? styles.stacked : styles.row}
    >
      <Text
        style={[
          textStyle(textRole),
          stacked ? null : styles.label,
          { color: colors.onSurface },
        ]}
      >
        {label}
      </Text>
      <MoneyText cents={cents} kind="real" amountStyle="body" sign={sign} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space[2] },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
  label: { flex: 1 },
});
