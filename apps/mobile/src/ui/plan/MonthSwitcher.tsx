// The month switcher on Plan (pocket-components § Month switcher, the row
// under the title on Activity and Plan; R26): previous / next chevrons, the
// month's name with its status dot and its dates, and _Ce mois-ci_ at the end
// of the row when away from the current month. Its words come from
// `monthSwitcherText` in `@pocket/shared`. The current month's name carries
// the highlighter as a text-box fill: a state, not a swipe, so it never draws
// in. Each step is a `SEGMENT_TICK`. The month list sheet (title tap) is not
// built yet, so the title is not a button and doesn't say _Choisir un mois._
import {
  addMonths,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthSwitcherText,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { IconButton } from "../system/IconButton";
import { useTheme } from "../theme";
import { PLAN_COPY } from "./copy";
import type { MonthBounds } from "./plan-data";

export function MonthSwitcher({
  month,
  today,
  bounds,
  rules,
  onChange,
}: {
  month: MonthKey;
  today: IsoDate;
  bounds: MonthBounds;
  rules: MonthStartRule[];
  onChange: (month: MonthKey) => void;
}) {
  const theme = useTheme();
  const text = monthSwitcherText(month, today, rules, { menu: false });
  const go = (next: MonthKey) => {
    haptic("segmentTick");
    onChange(next);
  };
  return (
    <View style={styles.row}>
      <IconButton
        icon="chevron_left"
        label={PLAN_COPY.previousMonth}
        disabled={month <= bounds.first}
        onPress={() => go(addMonths(month, -1))}
      />
      <View
        accessible
        accessibilityLabel={text.spoken}
        accessibilityLiveRegion="polite"
        style={styles.title}
      >
        <View style={styles.nameRow}>
          {/* The same box on every month, so the name doesn't shift. */}
          <View
            style={[
              styles.highlight,
              text.isCurrent && { backgroundColor: theme.pocket.highlight },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                textStyle("titleLarge"),
                {
                  color: text.isCurrent
                    ? theme.pocket.onHighlight
                    : theme.colors.onSurface,
                },
              ]}
            >
              {text.title}
            </Text>
          </View>
          {/* Open month: outline only (closed months, filled ink, come with Phase 5). */}
          <View
            style={[styles.dot, { borderColor: theme.pocket.pencilLine }]}
          />
        </View>
        {text.range ? (
          <Text
            style={[
              textStyle("bodySmall"),
              { color: theme.colors.onSurfaceVariant },
            ]}
          >
            {text.range}
          </Text>
        ) : null}
      </View>
      <IconButton
        icon="chevron_right"
        label={PLAN_COPY.nextMonth}
        disabled={month >= bounds.last}
        onPress={() => go(addMonths(month, 1))}
      />
      <View style={styles.spacer} />
      {text.isCurrent ? null : (
        <Button
          variant="text"
          label={PLAN_COPY.thisMonth}
          onPress={() => go(bounds.current)}
          style={styles.thisMonth}
        />
      )}
    </View>
  );
}

/**
 * _Mois à venir : seulement le plan._ (or, from Phase 5, _Modifié après
 * clôture_): the first line of the content under the switcher, `labelSmall`,
 * `onSurfaceVariant`, `space.4` side margins.
 */
export function MonthNote({ note }: { note: string }) {
  const { colors } = useTheme();
  return (
    <Text
      style={[
        textStyle("labelSmall"),
        styles.note,
        { color: colors.onSurfaceVariant },
      ]}
    >
      {note}
    </Text>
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
  // The text-box fill: a little room around the name, no tilt, no overhang.
  highlight: {
    borderRadius: corner.extraSmall,
    paddingHorizontal: space[1],
  },
  dot: {
    width: size.statusDot,
    height: size.statusDot,
    borderRadius: corner.full,
    // 1.5dp, the pencil outline; tokens have no pencil-line width yet
    // (contract change request), so the field border's 1.5dp stands in.
    borderWidth: size.fieldBorder,
  },
  spacer: { flex: 1 },
  thisMonth: { alignSelf: "center" },
  note: { paddingHorizontal: space[4], paddingBottom: space[2] },
});
