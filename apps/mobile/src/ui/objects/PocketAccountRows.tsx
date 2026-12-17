// The pocket's second page (pocket-objects § Account rows in the pocket): up
// to three accounts, today's balance over the planned one. Each row opens its
// account's sheet. From 130 % text the amounts go under the name.
import { type Id, OBJECTS_COPY, type PocketAccountRow } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { ROW_CORNER, rowRipple } from "./PaceRow";
import { usePocketInk } from "./tone";

export type PocketAccountRowsProps = {
  rows: readonly PocketAccountRow[];
  /** _aujourd’hui, puis au 4 janv._: what the two amounts are. */
  note: string | null;
  /** A lead account and its path already introduce the other accounts. */
  header?: boolean;
  onAccount: (id: Id) => void;
};

export function PocketAccountRows({
  rows,
  note,
  header = true,
  onAccount,
}: PocketAccountRowsProps) {
  const ink = usePocketInk();
  const { fontScale } = useWindowDimensions();
  const under = stacksAt(fontScale);
  const today = {
    ...amountTextStyle("account", "real"),
    ...(!header && { fontSize: 17 }),
  };
  const planned = { ...amountTextStyle("small", "planned"), lineHeight: 18 };
  return (
    <View>
      {header ? (
        <View style={styles.header}>
          <Text
            accessibilityRole="header"
            style={[
              textStyle("titleMedium"),
              styles.title,
              { color: ink.content },
            ]}
          >
            {OBJECTS_COPY.accounts}
          </Text>
          {note ? (
            <Text
              style={[
                textStyle("bodyMedium"),
                styles.note,
                { color: ink.pencil },
              ]}
            >
              {note}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View style={[styles.rows, !header && styles.afterPath]}>
        {rows.map((row) => (
          <RingPressable
            key={row.id}
            ring={{ radius: ROW_CORNER, color: ink.content, inside: true }}
            accessibilityRole="button"
            accessibilityLabel={row.spoken}
            android_ripple={rowRipple(ink)}
            onPress={() => onAccount(row.id)}
            style={[styles.row, !header && styles.single]}
          >
            <Icon
              name={row.icon as SymbolName}
              size={ICON}
              color={ink.content}
            />
            <View style={[styles.words, under && styles.under]}>
              <Text
                style={[
                  textStyle("titleMedium"),
                  styles.name,
                  under ? null : styles.grows,
                  { color: ink.content },
                ]}
              >
                {row.name}
              </Text>
              <View style={!header && styles.figures}>
                <Text
                  style={[
                    today,
                    under ? null : styles.end,
                    { color: ink.content },
                  ]}
                >
                  {widenSeparators(row.today, today)}
                </Text>
                {row.planned ? (
                  <Text
                    style={[
                      planned,
                      under ? null : styles.end,
                      { color: ink.pencil },
                    ]}
                  >
                    {row.until ? `${row.until} ` : ""}
                    {widenSeparators(row.planned, planned)}
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={styles.chevron}>
              <Icon
                name="chevron_right"
                size={size.iconDense}
                color={ink.content}
              />
            </View>
          </RingPressable>
        ))}
      </View>
    </View>
  );
}

const ICON = 22;

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    columnGap: space[3],
    paddingTop: 13,
    paddingLeft: space[5],
    paddingRight: space[8],
  },
  title: { fontFamily: "PocketText-Medium", lineHeight: 22 },
  note: { fontSize: 13, lineHeight: 18 },
  rows: { paddingTop: 3, paddingHorizontal: space[2] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    minHeight: size.pocketRow,
    paddingVertical: 5,
    paddingLeft: space[3],
    paddingRight: space[2],
    borderRadius: ROW_CORNER,
    overflow: "hidden",
  },
  afterPath: { paddingTop: space["1half"] },
  single: { minHeight: size.touchTarget },
  figures: { flexShrink: 1 },
  words: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    columnGap: space[2],
  },
  under: { flexDirection: "column", alignItems: "flex-start" },
  name: { fontFamily: "PocketText-Medium", lineHeight: 21 },
  grows: { flex: 1 },
  end: { textAlign: "right" },
  chevron: { marginLeft: -space[1], opacity: 0.75 },
});
