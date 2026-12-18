// One subscription (subscriptions.md § Android layout; pocket-components
// § Line row, plan variant): the group avatar, the name and the amount a
// month in pencil, the same unit on every row so the column compares, then
// the schedule summary, led by what is really paid when that isn't monthly
// (_29,99 € par an_), and the unit (_par mois_), then _13,49 € d’habitude, 15,99 € en décembre_ when the month is
// overridden. The summary stays on one line beside the unit: whole segments
// drop (bounds, mode, day, months), never an ellipsis; the spoken label keeps
// the full schedule. From 130 % text (`stacksAt`) the amount and its unit go
// under the name, the summary under them (beside it, the unit squeezed the
// summary to one letter a line, the 7c walk). The row opens the line editor.
import {
  fitSegments,
  formatMoney,
  joinSegments,
  monthName,
  spokenMoney,
} from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { useState } from "react";
import {
  StyleSheet,
  Text,
  type TextLayoutEvent,
  useWindowDimensions,
  View,
} from "react-native";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { GroupAvatar } from "../plan/GroupAvatar";
import { MoneyText, widenSeparators } from "../pocket/MoneyText";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import type { SubscriptionItem } from "./subscriptions-view";

export function SubscriptionRowItem({
  item,
  onPress,
}: {
  item: SubscriptionItem;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { row, group } = item;
  const max = row.columnSegments.filter((s) => s.kind !== "frequency").length;
  // Start the fitting over whenever the text or the room changes.
  const fitKey = `${joinSegments(row.columnSegments)}|${width}|${fontScale}`;
  const [fit, setFit] = useState({ key: fitKey, drop: 0 });
  const drop = fit.key === fitKey ? fit.drop : 0;
  const summary = joinSegments(fitSegments(row.columnSegments, drop));
  const onMetaLayout = (e: TextLayoutEvent) => {
    if (e.nativeEvent.lines.length > 1 && drop < max)
      setFit({ key: fitKey, drop: drop + 1 });
  };
  const muted = theme.colors.onSurfaceVariant;
  const stacked = stacksAt(fontScale);
  const name = (
    <Text
      style={[
        textStyle("bodyLarge"),
        styles.grow,
        { color: theme.colors.onSurface },
      ]}
    >
      {row.name}
    </Text>
  );
  const amount = (
    <MoneyText cents={row.column.cents} kind="planned" amountStyle="body" />
  );
  const schedule = (
    <Text
      onTextLayout={onMetaLayout}
      style={[textStyle("bodyMedium"), styles.grow, { color: muted }]}
    >
      {widenSeparators(summary, textStyle("bodyMedium"))}
    </Text>
  );
  const unit = (
    <Text style={[textStyle("bodyMedium"), { color: theme.pocket.pencil }]}>
      {row.column.unit}
    </Text>
  );

  if (row.next) {
    const when =
      Number(row.next.date.slice(-2)) +
      " " +
      monthName(Number(row.next.date.slice(5, 7)), "short");
    return (
      <RingPressable
        ring={{ radius: corner.small, inside: true }}
        accessibilityRole="button"
        accessibilityLabel={`${row.name}, ${when}, ${spokenMoney(row.next.amount)}. ${row.spoken}`}
        onPress={onPress}
        style={[
          styles.row,
          {
            minHeight: 50,
            paddingVertical: 6,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderColor: theme.pocket.divider,
          },
        ]}
      >
        <Text
          style={[
            textStyle("bodyMedium"),
            { width: 62, color: theme.pocket.pencil },
          ]}
        >
          {when}
        </Text>
        <View
          style={[
            styles.text,
            stacked
              ? null
              : {
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                },
          ]}
        >
          {name}
          <MoneyText
            cents={row.next.amount}
            kind="planned"
            amountStyle="pot"
            style={{ color: theme.pocket.ink }}
          />
        </View>
      </RingPressable>
    );
  }
  return (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      accessible
      accessibilityRole="button"
      accessibilityLabel={row.spoken}
      onPress={onPress}
      android_ripple={{
        color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
      }}
      style={styles.row}
    >
      {group ? <GroupAvatar group={group} size="row" /> : null}
      <View style={styles.text}>
        {stacked ? (
          <>
            {name}
            <View style={styles.amount}>
              {amount}
              {unit}
            </View>
            {schedule}
          </>
        ) : (
          <>
            <View style={styles.line}>
              {name}
              {amount}
            </View>
            <View style={styles.line}>
              {schedule}
              {unit}
            </View>
          </>
        )}
        {row.usual ? (
          <Text style={[textStyle("bodyMedium"), { color: muted }]}>
            {widenSeparators(row.usual, textStyle("bodyMedium"))}
          </Text>
        ) : null}
      </View>
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.listTwoLine,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[4],
  },
  text: { flex: 1, gap: space.half },
  line: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space[4],
  },
  amount: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: space[1],
  },
  grow: { flexShrink: 1 },
});
