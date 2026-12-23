// The month list sheet, _Choisir un mois_ (bars spec § Android build): a
// Compose modal bottom sheet (`surfaceContainerLow`, like the app's other
// sheets) opened from the month heading. Months newest first, scrolled to
// the selected one; each row has the name (a highlighter text-box fill on
// the current month, pencil for a future one) with its dates under it, and
// _Clôturé_ / _À venir_ / _En cours_ at the end. _Revenir à ce mois-ci_ stays
// above the list while away. Choosing a month closes the sheet.
import type { IsoDate, MonthKey, MonthStartRule } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { useRef } from "react";
import { type ScrollViewInstance, StyleSheet, Text, View } from "react-native";
import { amountTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { type CloseSheet, InfoSheet } from "../system/InfoSheet";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import {
  formMonthRows,
  MONTH_LIST_COPY,
  type MonthListRow,
  monthListRows,
} from "./month-list";

export function MonthListSheet({
  bounds,
  selected,
  today,
  rules,
  closed,
  marginFor,
  activityTotals,
  onChoose,
  onClose,
}: {
  bounds: { first: MonthKey; current: MonthKey; last: MonthKey };
  selected: MonthKey;
  today: IsoDate;
  rules: MonthStartRule[];
  closed: ReadonlySet<MonthKey>;
  marginFor?: (month: MonthKey) => number;
  activityTotals?: ReadonlyMap<MonthKey, number>;
  onChoose: (month: MonthKey) => void;
  onClose: () => void;
}) {
  const list = monthListRows({
    bounds,
    selected,
    today,
    rules,
    closed,
    marginFor,
    activityTotals,
  });
  return (
    <MonthChoices
      title={MONTH_LIST_COPY.title}
      spending={!!activityTotals}
      rows={list.rows}
      anchor={selected}
      back={list.backToNow ? bounds.current : undefined}
      onClose={onClose}
      onChoose={onChoose}
    />
  );
}

type Choice<V extends string> = Omit<MonthListRow, "month"> & { month: V };

/** Form options may skip unavailable months and include a no-end choice. */
export function FormMonthSheet<V extends string>({
  title,
  anchor,
  value,
  options,
  onClose,
  onChoose,
}: {
  title: string;
  anchor: MonthKey;
  value: V | null;
  options: readonly { value: V; label: string }[];
  onClose: () => void;
  onChoose: (month: V) => void;
}) {
  const rows = formMonthRows(options, value, anchor);
  const noEnd = rows.find((row) => row.month === "none");
  return (
    <MonthChoices
      title={title}
      rows={rows.filter((row) => row !== noEnd)}
      noEnd={noEnd}
      anchor={value && value !== "none" ? value : anchor}
      onClose={onClose}
      onChoose={onChoose}
    />
  );
}

function MonthChoices<V extends string>({
  title,
  rows,
  anchor,
  back,
  noEnd,
  spending,
  onClose,
  onChoose,
}: {
  title: string;
  rows: Choice<V>[];
  anchor: string;
  back?: V;
  noEnd?: Choice<V>;
  spending?: boolean;
  onClose: () => void;
  onChoose: (month: V) => void;
}) {
  const { pocket } = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  const choose = (month: V, close: CloseSheet) => {
    const same =
      (noEnd?.selected && noEnd.month === month) ||
      rows.some((r) => r.month === month && r.selected);
    // With the finger, not once the sheet has gone.
    if (!same) haptic("segmentTick");
    close(() => {
      onClose();
      if (!same) onChoose(month);
    });
  };
  return (
    <InfoSheet
      title={title}
      header={
        back
          ? (close) => (
              <View style={styles.back}>
                <Button
                  variant="text"
                  flush="start"
                  icon="undo"
                  label={MONTH_LIST_COPY.backToNow}
                  onPress={() => choose(back, close)}
                />
              </View>
            )
          : noEnd
            ? (close) => (
                <Row row={noEnd} onPress={() => choose(noEnd.month, close)} />
              )
            : undefined
      }
      footer={
        spending ? (
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: pocket.pencil, padding: space[3], textAlign: "center" },
            ]}
          >
            Dépensé au fil du mois
          </Text>
        ) : undefined
      }
      scrollRef={scroll}
      onClose={onClose}
    >
      {(close) =>
        rows.map((row) => (
          <Row
            key={row.month}
            row={row}
            onPress={() => choose(row.month, close)}
            onSelectedLayout={
              row.month === anchor
                ? (y) =>
                    scroll.current?.scrollTo({
                      y: Math.max(0, y - size.listTwoLine),
                      animated: false,
                    })
                : undefined
            }
          />
        ))
      }
    </InfoSheet>
  );
}

function Row({
  row,
  onPress,
  onSelectedLayout,
}: {
  row: Choice<string>;
  onPress: () => void;
  onSelectedLayout?: (y: number) => void;
}) {
  const { colors, pocket } = useTheme();
  const muted = colors.onSurfaceVariant;
  const pencil = row.mark === "pencil";
  const current = row.mark === "highlight";
  return (
    <RingPressable
      ring={{
        radius: corner.small,
        inside: true,
        color: row.selected ? colors.onSecondaryContainer : undefined,
      }}
      onPress={onPress}
      onLayout={
        onSelectedLayout
          ? (e) => onSelectedLayout(e.nativeEvent.layout.y)
          : undefined
      }
      accessibilityRole="button"
      accessibilityLabel={row.spoken}
      accessibilityState={{ selected: row.selected }}
      android_ripple={{ color: withOpacity(colors.onSurface, 0.1) }}
      style={[
        styles.row,
        Boolean(row.margin || row.spent) && styles.wrap,
        row.selected && { backgroundColor: colors.secondaryContainer },
      ]}
    >
      <View
        style={[
          styles.texts,
          Boolean(row.margin || row.spent) && styles.narrow,
        ]}
      >
        <View style={styles.nameLine}>
          <View
            style={[
              styles.fill,
              current && { backgroundColor: pocket.highlight },
            ]}
          >
            <Text
              style={[
                textStyle("titleMedium"),
                {
                  color: current
                    ? pocket.onHighlight
                    : pencil
                      ? pocket.pencil
                      : colors.onSurface,
                },
                pencil && styles.oblique,
              ]}
            >
              {row.title}
            </Text>
          </View>
        </View>
        {row.range ? (
          <Text style={[textStyle("bodySmall"), { color: muted }]}>
            {row.range}
          </Text>
        ) : null}
      </View>
      <View style={styles.end}>
        {row.spent ? (
          <Text style={[spent, { color: pocket.ink }]}>
            {widenSeparators(row.spent, spent)}
          </Text>
        ) : null}
        {row.margin ? (
          <Text
            style={[
              margin,
              styles.oblique,
              {
                color: row.selected
                  ? colors.onSecondaryContainer
                  : pocket.pencil,
              },
            ]}
          >
            {widenSeparators(row.margin, margin)}
          </Text>
        ) : null}
        {row.word ? (
          <Text style={[textStyle("bodySmall"), { color: muted }]}>
            {row.word}
          </Text>
        ) : null}
      </View>
    </RingPressable>
  );
}

const spent = amountTextStyle("body", "real", true);
const margin = textStyle("titleMedium");

const styles = StyleSheet.create({
  back: { alignItems: "flex-start", paddingHorizontal: space[6] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: size.listTwoLine,
    paddingHorizontal: space[6],
    paddingVertical: space[2],
  },
  wrap: { flexWrap: "wrap", rowGap: space[1] },
  end: { alignItems: "flex-end", marginStart: "auto", maxWidth: "100%" },
  narrow: { flexBasis: 120 },
  texts: { flex: 1, gap: space.half },
  nameLine: { flexDirection: "row" },
  // The text-box fill: a little room around the name, no tilt.
  fill: {
    borderRadius: corner.extraSmall,
    paddingHorizontal: space[1],
    marginStart: -space[1],
  },
  oblique: { transform: [{ skewX: "-10deg" }] },
});
