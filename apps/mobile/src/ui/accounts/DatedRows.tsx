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
import { Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { CrossFade } from "../system/CrossFade";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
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
        style={[
          textStyle("bodyLarge"),
          !stacked && styles.name,
          { color: pocket.ink },
        ]}
      >
        {label}
      </MoneyInText>
      {amount ? (
        <CrossFade
          value={amount}
          align={stacked ? "start" : "end"}
          style={styles.amount}
        >
          <Text
            style={[number, { color: planned ? pocket.pencil : pocket.ink }]}
          >
            {widenSeparators(amount, number)}
          </Text>
        </CrossFade>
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
        <CrossFade value={end.text} align="end">
          <Text style={[number, { color: pocket.pencil }]}>
            {widenSeparators(end.text, number)}
          </Text>
        </CrossFade>
      ) : null}
    </View>
  );
}

export function DatedRows({
  subject,
  from = 0,
  upcoming,
  history,
}: {
  subject: ComptesSelection;
  /** Its first row's place on the screen, as it arrives. */
  from?: number;
  upcoming: Account["upcoming"];
  history: Account["history"];
}) {
  const { pocket } = useTheme();
  const past = from + (upcoming ? 1 + upcoming.rows.length : 0);
  return (
    <RowMotion scope={subject.id} gap={size.sectionGap}>
      {upcoming ? (
        <View key="upcoming">
          <Arrive index={from}>
            <DetailHeading
              label={upcoming.heading}
              end={{ amount: upcoming.end, text: upcoming.endLabel }}
            />
          </Arrive>
          <RowMotion scope={subject.id}>
            {upcoming.rows.map((row, i) => (
              <Arrive key={row.id} index={from + 1 + i}>
                <DetailRow
                  label={row.label}
                  amount={row.amountLabel}
                  spoken={row.spoken}
                  date={row.dayLabel}
                  planned
                  divider={i > 0 && row.day !== upcoming.rows[i - 1]?.day}
                />
              </Arrive>
            ))}
          </RowMotion>
        </View>
      ) : null}
      <View key="history">
        <Arrive index={past}>
          <DetailHeading label={copy.history} />
        </Arrive>
        <RowMotion scope={subject.id}>
          {history.rows.length === 0 ? (
            <Arrive key="empty" index={past + 1}>
              <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
                {copy.emptyHistory}
              </Text>
            </Arrive>
          ) : null}
          {history.rows.map((row, i) => (
            <Arrive key={row.id} index={past + 1 + i}>
              <DetailRow
                label={row.label}
                amount={row.amountLabel}
                spoken={row.spoken}
                date={row.dayLabel}
                divider={i > 0 && row.dayLabel !== null}
                onPress={() => openTransaction(row.id)}
              />
            </Arrive>
          ))}
          {history.more ? (
            <Arrive key="more" index={past + 1 + history.rows.length}>
              <Button
                variant="text"
                flush="start"
                label={copy.seeAll}
                onPress={() => openActivityHistory(subject)}
              />
            </Arrive>
          ) : null}
        </RowMotion>
      </View>
    </RowMotion>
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
