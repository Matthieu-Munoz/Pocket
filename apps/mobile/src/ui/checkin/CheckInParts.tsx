// Point de la semaine's parts as locked (D14; cloture-point lock › Point de
// la semaine): the pocket's page (_Dépensé cette semaine_ with a column a
// day, read by tap, drag or TalkBack's adjust; _Reste à dépenser_ and the
// amount per day), a purchase's answers (the everyday lines as tiles in
// their group's colour, _Laisser hors plan_), the day's purchases, _Budget de
// la semaine_ (Home's bars) and _La semaine prochaine_ (Home's tickets).
//
// - `check-in.chip.assign-a-line-to-an-unplanned-transaction`: _Reste à
//   dépenser_ and the amount per day count from their painted values to the
//   engine's new ones (450 ms, `useCount`); reduced: at once.
import {
  type Cents,
  formatMoney,
  POINT_COPY as P,
  spokenMoney,
  type TicketsView,
} from "@pocket/shared";
import { corner, lock, motion, size, space } from "@pocket/tokens";
import { useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useCount } from "../close/CloseParts";
import { amountTextStyle, textStyle } from "../fonts";
import { objectTextStyle } from "../objects/object-type";
import { PocketFigure } from "../objects/PocketFigure";
import { Tickets } from "../objects/Ticket";
import { MoneyInText } from "../pocket/MoneyInText";
import { Button } from "../system/Button";
import { Icon, type SymbolName } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import type { DayColumnsView, PointChipView } from "./point-page";

/** Seven captions side by side: larger, _mer._ breaks. The reader is spoken whole. */
const CAPTION_CAP = 1.4;

// ---- the pocket ----

export function WeekPocketPage({
  view,
  forecast,
  perDay,
  read,
  reduced,
}: {
  view: DayColumnsView;
  forecast: Cents;
  perDay: Cents;
  read: (day: number | null) => void;
  reduced: boolean;
}) {
  const { pocket } = useTheme();
  const rest = useCount(forecast, reduced);
  const day = useCount(perDay, reduced);
  const reading = view.columns.some((c) => c.on);
  const label = textStyle("titleMedium");
  const pace = amountTextStyle("pace", "real");
  const small = textStyle("bodyMedium");
  return (
    <View style={styles.page}>
      <View style={styles.head}>
        <View
          accessible
          style={styles.grow}
          accessibilityLabel={`${view.label}, ${spokenMoney(view.amount)}`}
        >
          <Text style={[label, { color: pocket.onBrand }]}>{view.label}</Text>
          <PocketFigure
            cents={view.amount}
            kind="real"
            color={pocket.onBrand}
          />
        </View>
        {reading ? (
          <IconButton
            icon="close"
            label={P.backToWeek}
            color={pocket.onBrand}
            onPress={() => read(null)}
            testID="point-week"
          />
        ) : null}
      </View>
      <DayReader view={view} read={read} />
      {view.key ? (
        <View style={styles.key}>
          <View
            style={[styles.swatch, { backgroundColor: pocket.heroSwipe }]}
          />
          <MoneyInText style={[small, { color: pocket.brandPencil }]}>
            {view.key}
          </MoneyInText>
        </View>
      ) : null}
      <View style={styles.pace}>
        <View
          accessible
          accessibilityLabel={`${spokenMoney(forecast)}, ${P.remaining}`}
          style={styles.grow}
        >
          <MoneyInText
            style={[pace, { color: pocket.onBrand }]}
            testID="point-rest"
          >
            {formatMoney(rest, { centsMode: "always" })}
          </MoneyInText>
          <Text style={[small, { color: pocket.brandPencil }]}>
            {P.remaining}
          </Text>
        </View>
        <View
          accessible
          accessibilityLabel={`${spokenMoney(perDay)}, ${P.perDay}`}
          style={styles.grow}
        >
          <MoneyInText style={[pace, { color: pocket.onBrand }]}>
            {formatMoney(day, { centsMode: "always" })}
          </MoneyInText>
          <Text style={[small, { color: pocket.brandPencil }]}>{P.perDay}</Text>
        </View>
      </View>
    </View>
  );
}

/** The columns: tap or drag reads a day; the same day again, or ×, comes back to the week. */
function DayReader({
  view,
  read,
}: {
  view: DayColumnsView;
  read: (day: number | null) => void;
}) {
  const { pocket } = useTheme();
  const width = useRef(0);
  const drag = useRef<{
    x: number;
    y: number;
    moved: boolean;
    was: number | null;
  } | null>(null);
  const count = view.columns.length;
  const now = view.columns.findIndex((c) => c.on);
  const at = (x: number) =>
    Math.min(
      count - 1,
      Math.max(0, Math.floor((x * count) / Math.max(1, width.current))),
    );
  const caption = objectTextStyle("captionLoose");
  return (
    <View
      accessible
      focusable
      accessibilityLabel={P.dayReader}
      accessibilityRole="adjustable"
      accessibilityValue={{
        min: 0,
        max: count,
        now: now < 0 ? count : now,
        text: view.value,
      }}
      accessibilityActions={[
        { name: "increment" },
        { name: "decrement" },
        { name: "activate", label: P.backToWeek },
      ]}
      onAccessibilityAction={(e) => {
        const action = e.nativeEvent.actionName;
        if (action === "activate") return read(null);
        const from = now < 0 ? count : now;
        const to = from + (action === "increment" ? 1 : -1);
        read(to >= count ? null : Math.max(0, to));
      }}
      onLayout={(e) => {
        width.current = e.nativeEvent.layout.width;
      }}
      onTouchStart={(e) => {
        drag.current = {
          x: e.nativeEvent.locationX,
          y: e.nativeEvent.pageY,
          moved: false,
          was: now < 0 ? null : now,
        };
      }}
      onTouchMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const x = e.nativeEvent.locationX;
        const dx = Math.abs(x - d.x);
        const dy = Math.abs(e.nativeEvent.pageY - d.y);
        if (!d.moved && dy > space[2] && dy > dx) {
          drag.current = null;
          return;
        }
        if (dx > space["1half"]) d.moved = true;
        if (d.moved) read(at(x));
      }}
      onTouchCancel={() => {
        drag.current = null;
      }}
      onTouchEnd={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        const i = at(e.nativeEvent.locationX);
        if (!d.moved && d.was === i) read(null);
        else read(i);
      }}
      style={styles.reader}
      testID="point-days"
    >
      <View pointerEvents="none" style={styles.columns}>
        {view.columns.map((c) => (
          <View key={c.date} style={styles.column}>
            <View style={styles.well}>
              {c.unfiled > 0 ? (
                <View
                  style={[
                    styles.bar,
                    {
                      height: `${c.unfiled * 100}%`,
                      backgroundColor: pocket.heroSwipe,
                    },
                  ]}
                />
              ) : null}
              <View
                style={[
                  styles.bar,
                  c.filed > 0
                    ? { height: `${c.filed * 100}%`, minHeight: space[1] }
                    : styles.none,
                  {
                    backgroundColor: withOpacity(
                      pocket.planSegmentBill,
                      view.columns.some((x) => x.on) && !c.on
                        ? motion.stateLayer.disabledContent
                        : 1,
                    ),
                  },
                ]}
              />
            </View>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={CAPTION_CAP}
              style={[caption, { color: pocket.brandPencil }]}
            >
              {c.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---- a purchase's answers ----

/** The everyday lines as tiles in their group's colour: a tap files the purchase there. */
export function LineTiles({
  chips,
  onPick,
}: {
  chips: readonly PointChipView[];
  onPick: (chip: PointChipView) => void;
}) {
  const theme = useTheme();
  const name = textStyle("titleSmall");
  const small = objectTextStyle("caption");
  return (
    <View style={styles.tilesBox}>
      <Text style={[small, { color: theme.pocket.pencil }]}>{P.fileIn}</Text>
      <View style={styles.tiles}>
        {chips.map((c) => {
          const tone = theme.group(c.color);
          return (
            <View key={c.lineId} style={styles.tileCell}>
              <RingPressable
                ring={{ radius: corner.medium, inside: true }}
                accessibilityRole="button"
                accessibilityLabel={c.spoken}
                onPress={() => onPick(c)}
                android_ripple={{
                  color: withOpacity(
                    tone.onContainer,
                    motion.stateLayer.pressed,
                  ),
                }}
                style={[styles.tile, { backgroundColor: tone.container }]}
                testID="point-chip"
              >
                <Icon
                  name={c.icon as SymbolName}
                  size={size.iconDense}
                  color={tone.onContainer}
                />
                <View style={styles.grow}>
                  <Text
                    numberOfLines={1}
                    style={[name, { color: tone.onContainer }]}
                  >
                    {c.name}
                  </Text>
                  <MoneyInText
                    numberOfLines={1}
                    style={[small, { color: tone.onContainer }]}
                  >
                    {c.text}
                  </MoneyInText>
                </View>
              </RingPressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function KeepButton({ onPress }: { onPress: () => void }) {
  return (
    <View style={styles.center}>
      <Button
        variant="text"
        label={P.keep}
        onPress={onPress}
        testID="point-keep"
      />
    </View>
  );
}

// ---- under the pocket ----

export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string | null;
  children: React.ReactNode;
}) {
  const { colors, pocket } = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text
          accessibilityRole="header"
          style={[
            objectTextStyle("sectionTitle"),
            styles.grow,
            { color: colors.onSurface },
          ]}
        >
          {title}
        </Text>
        {aside ? (
          <MoneyInText
            style={[
              amountTextStyle("body", "planned"),
              { color: pocket.pencil },
            ]}
          >
            {aside}
          </MoneyInText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** The day read: its purchases with their line, _à ranger_ or _hors plan_. */
export function DayPurchases({
  rows,
}: {
  rows: readonly {
    id: string;
    name: string;
    tag: string | null;
    amount: Cents;
  }[];
}) {
  const { colors, pocket } = useTheme();
  const money = amountTextStyle("body", "real");
  if (rows.length === 0)
    return (
      <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
        {P.nothingSpent}
      </Text>
    );
  return (
    <View>
      {rows.map((r) => (
        <View
          key={r.id}
          accessible
          accessibilityLabel={`${r.name}${r.tag ? `, ${r.tag}` : ""}, ${spokenMoney(r.amount)}`}
          style={[styles.row, { borderBottomColor: pocket.divider }]}
        >
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.grow,
              { color: colors.onSurface },
            ]}
          >
            {r.name}
            {r.tag ? (
              <Text
                style={[textStyle("bodySmall"), { color: pocket.pencil }]}
              >{`  ${r.tag}`}</Text>
            ) : null}
          </Text>
          <MoneyInText style={[money, { color: colors.onSurface }]}>
            {formatMoney(r.amount)}
          </MoneyInText>
        </View>
      ))}
    </View>
  );
}

/** _La semaine prochaine_: Home's tickets, then what the account will hold. */
export function NextWeek({
  view,
  remain,
  onTicket,
  onAll,
}: {
  view: TicketsView;
  /** _Il restera 1 286,67 € sur ton compte courant._; null without an account. */
  remain: { text: string; spoken: string } | null;
  onTicket: (lineId: string) => void;
  onAll: () => void;
}) {
  const { pocket } = useTheme();
  const small = textStyle("bodyMedium");
  if (view.count === 0)
    return (
      <Text style={[small, { color: pocket.pencil }]}>{P.nothingPlanned}</Text>
    );
  return (
    <View style={styles.next}>
      <Tickets
        view={view}
        onTicket={(t) => onTicket(t.lineId)}
        onChoice={(t) => onTicket(t.lineId)}
        onAll={onAll}
      />
      {remain ? (
        <MoneyInText
          accessibilityLabel={remain.spoken}
          style={[small, { color: pocket.pencil }]}
        >
          {remain.text}
        </MoneyInText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: size.pocketInset,
    paddingTop: space[3],
    gap: space[2],
  },
  head: { flexDirection: "row", alignItems: "flex-start" },
  grow: { flex: 1 },
  reader: { height: lock.size.spendingPanel + space[6] },
  columns: { flex: 1, flexDirection: "row", gap: space[2] },
  column: { flex: 1, alignItems: "center", gap: space[1] },
  well: { flex: 1, alignSelf: "stretch", justifyContent: "flex-end" },
  bar: { borderRadius: corner.extraSmall },
  none: { height: space.half },
  key: { flexDirection: "row", alignItems: "center", gap: space["1half"] },
  swatch: {
    width: space[3],
    height: space[3],
    borderRadius: corner.extraSmall,
  },
  pace: { flexDirection: "row", gap: space[4], paddingBottom: space[2] },
  tilesBox: { gap: space[1] },
  tiles: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -space[1],
  },
  tileCell: { width: "50%", padding: space[1] },
  tile: {
    minHeight: size.touchTarget + space["1half"],
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingHorizontal: space[2] + space.half,
    borderRadius: corner.medium,
  },
  center: { alignItems: "center" },
  section: { gap: space[2] },
  sectionHead: { flexDirection: "row", alignItems: "baseline", gap: space[2] },
  row: {
    minHeight: size.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    borderBottomWidth: size.hairline,
  },
  next: { gap: space[2] },
});
