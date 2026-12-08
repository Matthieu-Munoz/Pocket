// The month switcher on Plan (pocket-components § Month switcher, plan.md
// § Android layout): previous / next chevrons, the month's name with its
// status dot and its dates, and _Ce mois-ci_ at the end of the row when away
// from the current month. The month list sheet (title tap) is not built yet.
import { addMonths, type MonthKey, type MonthStartRule } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { TitleSwipe } from "../pocket/TitleSwipe";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { useTheme } from "../theme";
import { PLAN_COPY } from "./copy";
import { monthDates, monthLabel, monthTitle } from "./labels";
import type { MonthBounds } from "./plan-data";

export function MonthSwitcher({
  month,
  bounds,
  rules,
  onChange,
}: {
  month: MonthKey;
  bounds: MonthBounds;
  rules: MonthStartRule[];
  onChange: (month: MonthKey) => void;
}) {
  const theme = useTheme();
  const dates = monthDates(month, rules);
  return (
    <View style={styles.row}>
      <IconButton
        icon="chevron_left"
        label={PLAN_COPY.previousMonth}
        disabled={month <= bounds.first}
        onPress={() => onChange(addMonths(month, -1))}
      />
      <View
        accessible
        accessibilityLabel={monthLabel(month, bounds.current, rules)}
        accessibilityLiveRegion="polite"
        style={styles.title}
      >
        <View style={styles.nameRow}>
          {month === bounds.current ? (
            // The current month carries the highlighter (rebrand spec § Surligneur).
            <TitleSwipe
              title={monthTitle(month, bounds.current)}
              textStyle={textStyle("titleLarge")}
              color={theme.colors.onSurface}
            />
          ) : (
            <Text
              numberOfLines={1}
              style={[
                textStyle("titleLarge"),
                { color: theme.colors.onSurface },
              ]}
            >
              {monthTitle(month, bounds.current)}
            </Text>
          )}
          {/* Open month: outline only (closed months, filled ink, come with Phase 5). */}
          <View
            style={[styles.dot, { borderColor: theme.pocket.pencilLine }]}
          />
        </View>
        {dates ? (
          <Text
            style={[
              textStyle("bodySmall"),
              { color: theme.colors.onSurfaceVariant },
            ]}
          >
            {dates}
          </Text>
        ) : null}
      </View>
      <IconButton
        icon="chevron_right"
        label={PLAN_COPY.nextMonth}
        disabled={month >= bounds.last}
        onPress={() => onChange(addMonths(month, 1))}
      />
      <View style={styles.spacer} />
      {month !== bounds.current ? (
        <Button
          variant="text"
          label={PLAN_COPY.thisMonth}
          onPress={() => onChange(bounds.current)}
          style={styles.thisMonth}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.topAppBarSmall,
    paddingHorizontal: space[1],
    paddingRight: space[3],
  },
  title: { paddingHorizontal: space[1], flexShrink: 1 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: space[2] },
  dot: {
    width: size.statusDot,
    height: size.statusDot,
    borderRadius: corner.full,
    borderWidth: 1.5,
  },
  spacer: { flex: 1 },
  thisMonth: { alignSelf: "center" },
});
