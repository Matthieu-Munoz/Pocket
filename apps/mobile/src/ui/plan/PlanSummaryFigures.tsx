// Plan's summary for the month shown, a receipt (plan.md § Android layout
// notes, audit P1): _Revenus prévus_ and _Dépenses prévues_ (labels
// `bodyLarge`, figures `amount.title`), a 1dp `outlineVariant` rule, then
// _Marge prévue_ (label `titleMedium`, figure `amount.display`), all pencil,
// right-aligned on the amount column. The minus before _Dépenses prévues_ is
// the equation's operator, not a sign on the amount; a negative margin keeps
// its own minus and gets one plain sentence under it, no color. TalkBack
// reads the receipt as one stop, in its order (`planReceiptLabel`). The first
// month starts with _Sur tes comptes au 15 décembre_, real money, in ink.
//
// Large text (10-accessibility § Text size and zoom): from 130 % (`stacksAt`,
// as Plan's line rows) each amount goes under its label, which then has the
// row's width and breaks only between words (at 200 % _Dépenses prévues_
// squeezed beside its amount broke as 'Dépe/nses'). From 150 % the receipt
// leads with its result (audit question 10, decided 15 December): _Marge
// prévue_ and its figure, the rule, then _Revenus prévus_ and _Dépenses
// prévues_, so at 200 % the margin isn't pushed under two stacked rows.
import {
  type Cents,
  MINUS,
  type MonthKey,
  type MonthStartRule,
  NBSP,
  openingLabelOf,
  type PlanSummary,
  planReceiptLabel,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import {
  type AmountKind,
  amountTextStyle,
  type MoneyStyle,
  type TextRoleStyle,
  textStyle,
} from "../fonts";
import { MoneyText, widenSeparators } from "../pocket/MoneyText";
import { useTheme } from "../theme";
import { AMOUNT_END } from "./amount-column";
import { PLAN_COPY } from "./copy";
import { negativeMargin, summaryRegionLabel } from "./labels";
import { from150 } from "./large-font";

export function PlanSummaryFigures({
  summary,
  month,
  currentMonth,
  rules,
}: {
  summary: PlanSummary;
  month: MonthKey;
  currentMonth: MonthKey;
  /** The budget's: they name the day a first month starts from. */
  rules?: MonthStartRule[];
}) {
  const { colors } = useTheme();
  const lead = from150(useWindowDimensions().fontScale);
  const over = negativeMargin(summary.margin);
  const terms = (
    <>
      {summary.opening === undefined ? null : (
        <Figure
          label={openingLabelOf(rules)}
          cents={summary.opening}
          kind="real"
          labelStyle={textStyle("bodyLarge")}
          amountStyle="title"
        />
      )}
      <Figure
        label={PLAN_COPY.income}
        cents={summary.income}
        labelStyle={textStyle("bodyLarge")}
        amountStyle="title"
      />
      <Figure
        label={PLAN_COPY.expenses}
        cents={summary.expenses}
        labelStyle={textStyle("bodyLarge")}
        amountStyle="title"
        operator
      />
    </>
  );
  const rule = (
    <View
      testID="receipt-rule"
      style={[styles.rule, { backgroundColor: colors.outlineVariant }]}
    />
  );
  const margin = (
    <Figure
      label={PLAN_COPY.margin}
      cents={summary.margin}
      labelStyle={textStyle("titleMedium")}
      amountStyle="display"
    />
  );
  const overStyle = [
    textStyle("bodyMedium"),
    styles.over,
    { color: colors.onSurfaceVariant },
  ];
  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={summaryRegionLabel(month, currentMonth)}
      style={styles.root}
    >
      <View accessible accessibilityLabel={planReceiptLabel(summary, rules)}>
        {lead ? (
          <>
            {margin}
            {rule}
            {terms}
          </>
        ) : (
          <>
            {terms}
            {rule}
            {margin}
          </>
        )}
      </View>
      {over ? (
        <Text style={overStyle}>{widenSeparators(over, overStyle)}</Text>
      ) : null}
    </View>
  );
}

function Figure({
  label,
  cents,
  labelStyle,
  amountStyle,
  kind = "planned",
  operator = false,
}: {
  label: string;
  cents: Cents;
  labelStyle: TextRoleStyle;
  amountStyle: MoneyStyle;
  /** The opening is real money, in ink; the plan is pencil. */
  kind?: AmountKind;
  /** The receipt's minus before the amount: the equation's operator. */
  operator?: boolean;
}) {
  const { colors, pocket } = useTheme();
  const { fontScale } = useWindowDimensions();
  const money = (
    <MoneyText cents={cents} kind={kind} amountStyle={amountStyle} />
  );
  return (
    <View style={stacksAt(fontScale) ? styles.figureStacked : styles.figure}>
      <Text style={[labelStyle, styles.label, { color: colors.onSurface }]}>
        {label}
      </Text>
      {operator ? (
        <View style={styles.amount}>
          <Text
            style={[
              amountTextStyle(amountStyle, "planned"),
              { color: pocket.pencil },
            ]}
          >
            {`${MINUS}${NBSP}`}
          </Text>
          {money}
        </View>
      ) : (
        money
      )}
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
    // On the lines' amount column; the rule keeps the page's margins.
    paddingEnd: AMOUNT_END - space[4],
    paddingVertical: space[1],
  },
  figureStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    paddingVertical: space[1],
  },
  label: { flexShrink: 1 },
  amount: { flexDirection: "row", alignItems: "baseline" },
  rule: { height: 1, marginVertical: space[1] },
  over: { marginTop: space[2] },
});
