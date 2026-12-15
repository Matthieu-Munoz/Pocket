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
import { textStyle } from "../fonts";
import { Button } from "../system/Button";
import { type CloseSheet, InfoSheet } from "../system/InfoSheet";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import {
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
  onChoose,
  onClose,
}: {
  bounds: { first: MonthKey; current: MonthKey; last: MonthKey };
  selected: MonthKey;
  today: IsoDate;
  rules: MonthStartRule[];
  closed: ReadonlySet<MonthKey>;
  onChoose: (month: MonthKey) => void;
  onClose: () => void;
}) {
  const scroll = useRef<ScrollViewInstance>(null);
  const list = monthListRows({ bounds, selected, today, rules, closed });
  const choose = (month: MonthKey, close: CloseSheet) =>
    close(() => {
      onClose();
      if (month !== selected) onChoose(month);
    });
  return (
    <InfoSheet
      title={MONTH_LIST_COPY.title}
      header={
        list.backToNow
          ? (close) => (
              <View style={styles.back}>
                <Button
                  variant="text"
                  icon="undo"
                  label={MONTH_LIST_COPY.backToNow}
                  onPress={() => choose(bounds.current, close)}
                />
              </View>
            )
          : undefined
      }
      scrollRef={scroll}
      onClose={onClose}
    >
      {(close) =>
        list.rows.map((row) => (
          <Row
            key={row.month}
            row={row}
            onPress={() => choose(row.month, close)}
            onSelectedLayout={
              row.selected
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
  row: MonthListRow;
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
        row.selected && { backgroundColor: colors.secondaryContainer },
      ]}
    >
      <View style={styles.texts}>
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
      {row.word ? (
        <Text style={[textStyle("bodySmall"), { color: muted }]}>
          {row.word}
        </Text>
      ) : null}
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  back: { alignItems: "flex-start", paddingHorizontal: space[3] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: size.listTwoLine,
    paddingHorizontal: space[6],
    paddingVertical: space[2],
  },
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
