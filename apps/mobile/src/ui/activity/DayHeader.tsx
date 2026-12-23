// A day in Activity (pocket-components § Day header): _Aujourd’hui_, _Hier_,
// _Mardi 8 décembre_ (or _Avant Pocket_) in titleSmall, the money that left
// that day in amount.small ink, and the day's income _2 580,00 € entrés_
// after it; when the three don't fit one line, the income wraps to a second
// line at the end and the header grows. Sticky in its list; a heading
// (level 3) read as one sentence. Month headers (search) are one level up:
// titleMedium, 48dp.
import {
  activityHighlights,
  type Cents,
  formatMoney,
  spokenMoney,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { amountFamily, amountTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { CrossFade } from "../system/CrossFade";
import { useTheme } from "../theme";
import type { DayHeaderText } from "./days";

export function DayHeader({
  label,
  header,
}: {
  label: string;
  header: DayHeaderText;
}) {
  const { colors, pocket } = useTheme();
  const amount = [amountTextStyle("small", "real"), { color: pocket.pencil }];
  // From 130 %, the total under the day, start-aligned (activity.md:48).
  const stacked = stacksAt(useWindowDimensions().fontScale);
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={header.spoken}
      style={[
        styles.day,
        stacked ? styles.dayStacked : null,
        { backgroundColor: colors.surface },
      ]}
    >
      <Text
        numberOfLines={stacked ? undefined : 1}
        style={[
          textStyle("titleSmall"),
          styles.label,
          { color: colors.onSurface },
        ]}
      >
        {label}
      </Text>
      <View style={stacked ? styles.figuresStacked : styles.figures}>
        {header.total ? (
          <CrossFade value={header.total} align={stacked ? "start" : "end"}>
            <Text style={amount}>{widenSeparators(header.total, amount)}</Text>
          </CrossFade>
        ) : null}
        {header.income ? (
          <CrossFade value={header.income} align={stacked ? "start" : "end"}>
            <Text style={amount}>{widenSeparators(header.income, amount)}</Text>
          </CrossFade>
        ) : null}
      </View>
    </View>
  );
}

export function MonthHeader({
  title,
  query,
}: {
  title: string;
  query?: string;
}) {
  const { colors, pocket } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="header"
      style={[styles.month, { backgroundColor: colors.surface }]}
    >
      <Text style={[textStyle("titleMedium"), { color: colors.onSurface }]}>
        {query
          ? activityHighlights(title, query).map((chunk, i) => (
              <Text
                // biome-ignore lint/suspicious/noArrayIndexKey: adjacent text runs have no identity
                key={`${chunk.text}-${i}`}
                style={
                  chunk.match
                    ? {
                        backgroundColor: pocket.highlight,
                        color: pocket.onHighlight,
                      }
                    : null
                }
              >
                {chunk.text}
              </Text>
            ))
          : title}
      </Text>
    </View>
  );
}

/** A year of a search that spans two or more: its name, its total. */
export function YearHeader({ year, total }: { year: number; total: Cents }) {
  const { colors } = useTheme();
  const text = [textStyle("titleLarge"), { color: colors.onSurface }];
  const amount = [
    text,
    { fontFamily: amountFamily("real", true), flexShrink: 1 },
  ];
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${year}, ${spokenMoney(total)}`}
      style={styles.year}
    >
      <Text style={text}>{year}</Text>
      <Text style={amount}>
        {widenSeparators(formatMoney(total, { centsMode: "always" }), amount)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  year: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: space[4],
    minHeight: size.touchTarget,
    paddingHorizontal: space[4],
    paddingTop: space[6],
  },
  day: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: space[4],
    minHeight: size.dayHeader,
    paddingHorizontal: space[4],
    paddingTop: space[6],
    paddingBottom: space[1],
  },
  label: { flexShrink: 1 },
  // Pushed to the end; wraps whole to a second line when it doesn't fit.
  figures: {
    marginLeft: "auto",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    columnGap: space[3],
  },
  dayStacked: { flexDirection: "column", alignItems: "flex-start" },
  figuresStacked: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    columnGap: space[3],
  },
  month: {
    minHeight: size.touchTarget,
    justifyContent: "center",
    paddingHorizontal: space[4],
    paddingTop: space[4],
  },
});
