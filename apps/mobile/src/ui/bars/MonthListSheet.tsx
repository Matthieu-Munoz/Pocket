// The month list sheet, _Choisir un mois_ (bars spec § Android build): a
// Compose modal bottom sheet (`surfaceContainerLow`, like the app's other
// sheets) opened from the month heading. Months newest first, scrolled to
// the selected one; each row has the name (a highlighter text-box fill on
// the current month, pencil for a future one) with its dates under it, and
// _Clôturé_ / _À venir_ / _En cours_ at the end. _Revenir à ce mois-ci_ sits
// at the top while away. Choosing a month closes the sheet.
import {
  ModalBottomSheet,
  type ModalBottomSheetRef,
  RNHostView,
} from "@expo/ui/jetpack-compose";
import type { IsoDate, MonthKey, MonthStartRule } from "@pocket/shared";
import { corner, elevation, size, space } from "@pocket/tokens";
import { useRef } from "react";
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { textStyle } from "../fonts";
import { closeAfter } from "../settle";
import { Button } from "../system/Button";
import { PocketHost } from "../system/PocketHost";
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
  const { colors } = useTheme();
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const ref = useRef<ModalBottomSheetRef>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const list = monthListRows({ bounds, selected, today, rules, closed });
  const choose = (month: MonthKey) => {
    const sheet = ref.current;
    closeAfter(sheet ? () => sheet.hide() : undefined, () => {
      onClose();
      if (month !== selected) onChoose(month);
    });
  };
  // Full height less the status bar, the handle's 48dp and the title's row.
  const maxHeight =
    height -
    insets.top -
    size.touchTarget -
    size.topAppBarSmall -
    insets.bottom;
  return (
    <PocketHost style={styles.host}>
      <ModalBottomSheet
        ref={ref}
        onDismissRequest={onClose}
        skipPartiallyExpanded
        containerColor={colors.surfaceContainerLow}
        scrimColor={withOpacity(colors.scrim, elevation.scrimOpacity)}
      >
        <RNHostView matchContents={{ vertical: true }}>
          <View style={{ width, paddingBottom: insets.bottom + space[4] }}>
            <Text
              accessibilityRole="header"
              style={[
                textStyle("headlineSmall"),
                styles.title,
                { color: colors.onSurface },
              ]}
            >
              {MONTH_LIST_COPY.title}
            </Text>
            {list.backToNow ? (
              <View style={styles.back}>
                <Button
                  variant="text"
                  icon="undo"
                  label={MONTH_LIST_COPY.backToNow}
                  onPress={() => choose(bounds.current)}
                />
              </View>
            ) : null}
            <ScrollView ref={scroll} style={{ maxHeight }}>
              {list.rows.map((row) => (
                <Row
                  key={row.month}
                  row={row}
                  onPress={() => choose(row.month)}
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
              ))}
            </ScrollView>
          </View>
        </RNHostView>
      </ModalBottomSheet>
    </PocketHost>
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
    <Pressable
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
              numberOfLines={1}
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
          <Text
            numberOfLines={1}
            style={[textStyle("bodySmall"), { color: muted }]}
          >
            {row.range}
          </Text>
        ) : null}
      </View>
      {row.word ? (
        <Text style={[textStyle("bodySmall"), { color: muted }]}>
          {row.word}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", width: 0, height: 0 },
  title: { paddingHorizontal: space[6], paddingBottom: space[2] },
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
