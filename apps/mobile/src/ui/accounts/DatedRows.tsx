import {
  type ComptesSelection,
  type ComptesView,
  COMPTES_COPY as copy,
  spokenMoney,
} from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { MoneyInText } from "../pocket/MoneyInText";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { openActivityHistory, openTransaction } from "./routes";

type Account = Extract<ComptesView["detail"], { kind: "account" }>;

export function DetailRow({
  label,
  amount,
  spoken,
  onPress,
  planned = false,
  date,
  divider,
}: {
  label: string;
  amount?: string | undefined;
  spoken: string;
  onPress?: () => void;
  planned?: boolean;
  /** A null date still occupies its column, undefined means an undated list. */
  date?: string | null;
  divider?: boolean;
}) {
  const { pocket, colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = stacksAt(fontScale);
  const number = amountTextStyle("body", planned ? "planned" : "real");
  const content = (
    <>
      {date !== undefined && (!stacked || date) ? (
        <Text
          style={[
            textStyle("bodyMedium"),
            !stacked && styles.day,
            { color: pocket.pencil },
          ]}
        >
          {date}
        </Text>
      ) : null}
      {/* The label can be an amount sentence (the savings' loose line). */}
      <MoneyInText
        numberOfLines={stacked ? undefined : 2}
        style={[
          textStyle("bodyLarge"),
          !stacked && styles.name,
          { color: pocket.ink },
        ]}
      >
        {label}
      </MoneyInText>
      {amount ? (
        <Text
          style={[
            number,
            styles.amount,
            { color: planned ? pocket.pencil : pocket.ink },
          ]}
        >
          {widenSeparators(amount, number)}
        </Text>
      ) : null}
    </>
  );
  const style = [
    stacked ? styles.stacked : styles.row,
    {
      minHeight: onPress
        ? size.touchTarget
        : date === null && !divider
          ? size.datedRowSameDay
          : size.datedRow,
    },
    divider && {
      borderTopColor: colors.outlineVariant,
      borderTopWidth: StyleSheet.hairlineWidth,
    },
  ];
  return onPress ? (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      onPress={onPress}
      style={style}
    >
      {content}
    </RingPressable>
  ) : (
    <View accessible accessibilityLabel={spoken} style={style}>
      {content}
    </View>
  );
}

export function DetailHeading({
  label,
  end,
}: {
  label: string;
  end?: { amount: number; text: string };
}) {
  const { pocket } = useTheme();
  const number = amountTextStyle("body", "planned", true);
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={
        end ? `${label}, ${spokenMoney(end.amount, { planned: true })}` : label
      }
      style={styles.heading}
    >
      <Text style={[textStyle("titleMedium"), { color: pocket.ink }]}>
        {label}
      </Text>
      {end ? (
        <Text style={[number, { color: pocket.pencil }]}>
          {widenSeparators(end.text, number)}
        </Text>
      ) : null}
    </View>
  );
}

export function DatedRows({
  subject,
  upcoming,
  history,
}: {
  subject: ComptesSelection;
  upcoming: Account["upcoming"];
  history: Account["history"];
}) {
  const { pocket } = useTheme();
  return (
    <>
      {upcoming ? (
        <View>
          <DetailHeading
            label={upcoming.heading}
            end={{ amount: upcoming.end, text: upcoming.endLabel }}
          />
          {upcoming.rows.map((row, i) => (
            <DetailRow
              key={row.id}
              label={row.label}
              amount={row.amountLabel}
              spoken={row.spoken}
              date={row.dayLabel}
              planned
              divider={i > 0 && row.day !== upcoming.rows[i - 1]?.day}
            />
          ))}
        </View>
      ) : null}
      <View>
        <DetailHeading label={copy.history} />
        {history.rows.length === 0 ? (
          <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
            {copy.emptyHistory}
          </Text>
        ) : null}
        {history.rows.map((row, i) => (
          <DetailRow
            key={row.id}
            label={row.label}
            amount={row.amountLabel}
            spoken={row.spoken}
            date={row.dayLabel}
            divider={i > 0 && row.dayLabel !== null}
            onPress={() => openTransaction(row.id)}
          />
        ))}
        {history.more ? (
          <Button
            variant="text"
            label={copy.seeAll}
            onPress={() => openActivityHistory(subject)}
          />
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space[2] },
  stacked: { paddingVertical: space[2] },
  day: { width: size.dayColumn },
  name: { flex: 1 },
  amount: { maxWidth: "100%" },
  heading: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    flexWrap: "wrap",
    paddingBottom: space[1],
  },
});
