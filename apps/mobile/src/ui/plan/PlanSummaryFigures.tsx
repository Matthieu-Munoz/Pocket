// Plan's three figures for the month shown (plan.md § Android layout, § Data):
// _Revenus prévus_, _Dépenses prévues_, _Marge prévue_, all pencil. A negative
// margin keeps its minus sign and gets one plain sentence under it, no color.
//
// Large text (10-accessibility § Text size and zoom): from 130 % (`stacksAt`,
// as Plan's line rows) each amount goes under its label, which then has the
// row's width and breaks only between words (at 200 % _Dépenses prévues_
// squeezed beside its amount broke as 'Dépe/nses').
import { type MonthKey, type PlanSummary, spokenMoney } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { type TextRoleStyle, textStyle } from "../fonts";
import { MoneyText } from "../pocket/MoneyText";
import { useTheme } from "../theme";
import { PLAN_COPY } from "./copy";
import { negativeMargin, summaryRegionLabel } from "./labels";

export function PlanSummaryFigures({
  summary,
  month,
  currentMonth,
}: {
  summary: PlanSummary;
  month: MonthKey;
  currentMonth: MonthKey;
}) {
  const { colors } = useTheme();
  const over = negativeMargin(summary.margin);
  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={summaryRegionLabel(month, currentMonth)}
      style={styles.root}
    >
      <Figure
        label={PLAN_COPY.income}
        cents={summary.income}
        labelStyle={textStyle("bodyLarge")}
      />
      <Figure
        label={PLAN_COPY.expenses}
        cents={summary.expenses}
        labelStyle={textStyle("bodyLarge")}
      />
      <Figure
        label={PLAN_COPY.margin}
        cents={summary.margin}
        labelStyle={textStyle("titleMedium")}
      />
      {over ? (
        <Text
          style={[
            textStyle("bodyMedium"),
            styles.over,
            { color: colors.onSurfaceVariant },
          ]}
        >
          {over}
        </Text>
      ) : null}
    </View>
  );
}

function Figure({
  label,
  cents,
  labelStyle,
}: {
  label: string;
  cents: number;
  labelStyle: TextRoleStyle;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${spokenMoney(cents)}`}
      style={stacksAt(fontScale) ? styles.figureStacked : styles.figure}
    >
      <Text style={[labelStyle, styles.label, { color: colors.onSurface }]}>
        {label}
      </Text>
      <MoneyText cents={cents} kind="planned" amountStyle="title" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: space[4], paddingTop: space[2] },
  figure: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space[4],
    paddingVertical: space[1],
  },
  figureStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    paddingVertical: space[1],
  },
  label: { flexShrink: 1 },
  over: { marginTop: space[2] },
});
