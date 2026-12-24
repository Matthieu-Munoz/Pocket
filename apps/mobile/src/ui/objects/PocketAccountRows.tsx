// The pocket's second page (pocket-objects § Account rows in the pocket): up
// to three accounts, today's balance over the planned one. Each row opens its
// account's sheet; held, its menu from Comptes. From 130 % text the amounts go under the name.
import { type Id, OBJECTS_COPY, type PocketAccountRow } from "@pocket/shared";
import { lock, size, space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useHoldMenu } from "../accounts/hold-menu";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { CrossFade } from "../system/CrossFade";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { objectTextStyle } from "./object-type";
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
  return (
    <View>
      {header ? (
        <View style={styles.header}>
          <Text
            accessibilityRole="header"
            style={[objectTextStyle("name"), { color: ink.content }]}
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
        <RowMotion scope="">
          {rows.map((row) => (
            <AccountRow
              key={row.id}
              row={row}
              header={header}
              onPress={() => onAccount(row.id)}
            />
          ))}
        </RowMotion>
      </View>
    </View>
  );
}

/** One account: a press opens its sheet, a hold its menu from Comptes. */
function AccountRow({
  row,
  header,
  onPress,
}: {
  row: PocketAccountRow;
  header: boolean;
  onPress: () => void;
}) {
  const ink = usePocketInk();
  const under = stacksAt(useWindowDimensions().fontScale);
  const { hold, menu } = useHoldMenu({ kind: "account", id: row.id });
  // Under no header, a row's balance is a pot's: 17 / 23.
  const today = amountTextStyle(header ? "account" : "pot", "real");
  const planned = {
    ...amountTextStyle("small", "planned"),
    lineHeight: lock.lineHeight.tight,
  };
  return (
    <View>
      <RingPressable
        ring={{ radius: ROW_CORNER, color: ink.content, inside: true }}
        accessibilityRole="button"
        accessibilityLabel={row.spoken}
        android_ripple={rowRipple(ink)}
        {...hold}
        onPress={onPress}
        style={[styles.row, !header && styles.single]}
      >
        <Icon name={row.icon as SymbolName} size={ICON} color={ink.content} />
        <View style={[styles.words, under && styles.under]}>
          <Text
            style={[
              objectTextStyle("name"),
              under ? null : styles.grows,
              { color: ink.content },
            ]}
          >
            {row.name}
          </Text>
          <View style={!header && styles.figures}>
            <CrossFade quiet value={row.today} align={under ? "start" : "end"}>
              <Text
                style={[
                  today,
                  under ? null : styles.end,
                  { color: ink.content },
                ]}
              >
                {widenSeparators(row.today, today)}
              </Text>
            </CrossFade>
            {row.planned ? (
              <CrossFade
                quiet
                value={`${row.until ?? ""} ${row.planned}`}
                align={under ? "start" : "end"}
              >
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
              </CrossFade>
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
      {menu}
    </View>
  );
}

const ICON = lock.size.objectIcon;

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    columnGap: space[3],
    paddingTop: lock.space.cardTop,
    paddingLeft: space[5],
    paddingRight: space[8],
  },
  note: { fontSize: lock.fontSize.note, lineHeight: lock.lineHeight.note },
  rows: { paddingTop: lock.space.tight, paddingHorizontal: space[2] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: lock.space.rowGap,
    minHeight: size.pocketRow,
    paddingVertical: lock.space.rowPadV,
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
  grows: { flex: 1 },
  end: { textAlign: "right" },
  chevron: { marginLeft: -space[1], opacity: lock.opacity.chevron },
});
