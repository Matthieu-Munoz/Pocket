// A band of Plan (plan.md § Android layout notes, audit P2): its name
// (`titleMedium`, `onSurface`) and its subtotal (`amount.title`, pencil) on
// the receipt's amount column, `space.6` above it. A heading (the bands are
// the screen's sections, the groups the level below), read as one stop:
// _Charges, 1188 euros 48 prévus._ From 130 % the subtotal goes under the
// name, as the receipt's figures do.
import {
  type Cents,
  type LineKind,
  PLAN_BAND_TITLES,
  spokenBandLabel,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { MoneyText } from "../pocket/MoneyText";
import { useTheme } from "../theme";

export function BandHeader({
  kind,
  subtotal,
}: {
  kind: LineKind;
  subtotal: Cents;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={spokenBandLabel({ kind, subtotal })}
      style={stacksAt(fontScale) ? styles.stacked : styles.row}
    >
      <Text
        style={[
          textStyle("titleMedium"),
          styles.name,
          { color: colors.onSurface },
        ]}
      >
        {PLAN_BAND_TITLES[kind]}
      </Text>
      <MoneyText cents={subtotal} kind="planned" amountStyle="title" />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space[4],
    paddingHorizontal: space[4],
    marginTop: space[6],
  },
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    paddingHorizontal: space[4],
    marginTop: space[6],
  },
  name: { flexShrink: 1 },
});
