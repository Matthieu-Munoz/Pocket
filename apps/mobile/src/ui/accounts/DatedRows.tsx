import {
  type ComptesSelection,
  type ComptesView,
  COMPTES_COPY as copy,
  spokenMoney,
} from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { amountTextStyle, sheetAmountStyle, textStyle } from "../fonts";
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
  const minHeight = onPress
    ? size.touchTarget
    : date === null && !divider
      ? size.datedRowSameDay
      : size.datedRow;
  const style = [
    stacked ? styles.stacked : styles.row,
    {
      minHeight,
      // FC-15: first-line alignment, the one-line row still centred.
      ...(stacked
        ? null
        : {
            paddingVertical: Math.max(
              0,
              (minHeight - textStyle("bodyLarge").lineHeight * fontScale) / 2,
            ),
          }),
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
  const number = sheetAmountStyle("body", "planned", "semiBold");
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
            flush="start"
            label={copy.seeAll}
            onPress={() => openActivityHistory(subject)}
          />
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  // FC-15: the date and the amount sit on the first line of a wrapped label.
  row: { flexDirection: "row", alignItems: "flex-start", gap: space[2] },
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
