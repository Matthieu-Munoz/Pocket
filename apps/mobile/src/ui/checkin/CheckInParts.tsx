// Point de la semaine's parts as locked (D14; cloture-point lock › Point de
// la semaine): the pocket's page (_Dépensé cette semaine_ with a column a
// day, read by tap, drag or TalkBack's adjust; _Reste à dépenser_ and the
// amount per day), a purchase's answers (the everyday lines as tiles in
// their group's colour, _Laisser hors plan_), the day's purchases, _Budget de
// la semaine_ (Home's bars) and _La semaine prochaine_ (Home's tickets).
//
// - `check-in.chip.assign-a-line-to-an-unplanned-transaction`: _Reste à
//   dépenser_ and the amount per day count from their painted values to the
//   engine's new ones (450 ms, `Counted`); a sync's, or reduced: they
//   cross-fade.
// - Reading a day: the other columns dim and × fades in; the figure follows
//   the finger at once.
import {
  type Cents,
  COMPTES_COPY,
  formatMoney,
  type Id,
  POINT_COPY as P,
  spokenMoney,
  type TicketsView,
  type TicketView,
} from "@pocket/shared";
import { corner, lock, motion, size, space } from "@pocket/tokens";
import { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { OperationMenu } from "../activity/OperationMenu";
import { ROW_MENU } from "../activity/SwipeRow";
import { amountTextStyle, textStyle } from "../fonts";
import { objectTextStyle } from "../objects/object-type";
import { PocketClose } from "../objects/PocketClose";
import { PocketFigure } from "../objects/PocketFigure";
import { Tickets } from "../objects/Ticket";
import { ownChangeNow } from "../own-change";
import { MoneyInText } from "../pocket/MoneyInText";
import { Button } from "../system/Button";
import { ToneTile } from "../system/ChoiceParts";
import { Counted } from "../system/Counted";
import { CrossFade } from "../system/CrossFade";
import { FadeTo } from "../system/FadeTo";
import { haptic } from "../system/haptics";
import { Icon, type SymbolName } from "../system/Icon";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { SharedAxis } from "../system/SharedAxis";
import { useTheme } from "../theme";
import type { DayColumnsView, PointChipView } from "./point-page";

/** Seven captions side by side: larger, _mer._ breaks. The reader is spoken whole. */
const CAPTION_CAP = 1.4;

/** The × takes no other place than its own: it fades there. */
const inPlace = () => 0 as const;

// ---- the pocket ----

export function WeekPocketPage({
  view,
  forecast,
  perDay,
  read,
}: {
  view: DayColumnsView;
  forecast: Cents;
  perDay: Cents;
  read: (day: number | null) => void;
}) {
  const { pocket } = useTheme();
  const own = ownChangeNow();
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
        <SharedAxis
          at={reading ? "day" : "week"}
          direction={inPlace}
          style={styles.close}
        >
          {reading ? (
            <PocketClose
              label={P.backToWeek}
              color={pocket.onBrand}
              onPress={() => read(null)}
              testID="point-week"
            />
          ) : null}
        </SharedAxis>
      </View>
      <DayReader view={view} read={read} />
      <Reveal open={Boolean(view.key)} gap={space[2]}>
        <View style={styles.key}>
          <View
            style={[styles.swatch, { backgroundColor: pocket.heroSwipe }]}
          />
          <MoneyInText style={[small, { color: pocket.brandPencil }]}>
            {view.key ?? ""}
          </MoneyInText>
        </View>
      </Reveal>
      <View style={styles.pace}>
        <View
          accessible
          accessibilityLabel={`${spokenMoney(forecast)}, ${P.remaining}`}
          style={styles.grow}
        >
          <Counted cents={forecast} counts={own}>
            {(rest) => (
              <MoneyInText
                style={[pace, { color: pocket.onBrand }]}
                testID="point-rest"
              >
                {formatMoney(rest, { centsMode: "always" })}
              </MoneyInText>
            )}
          </Counted>
          <Text style={[small, { color: pocket.brandPencil }]}>
            {P.remaining}
          </Text>
        </View>
        <View
          accessible
          accessibilityLabel={`${spokenMoney(perDay)}, ${P.perDay}`}
          style={styles.grow}
        >
          <Counted cents={perDay} counts={own}>
            {(day) => (
              <MoneyInText style={[pace, { color: pocket.onBrand }]}>
                {formatMoney(day, { centsMode: "always" })}
              </MoneyInText>
            )}
          </Counted>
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
              <FadeTo
                opacity={
                  now >= 0 && !c.on ? motion.stateLayer.disabledContent : 1
                }
                style={[
                  styles.bar,
                  c.filed > 0
                    ? { height: `${c.filed * 100}%`, minHeight: space[1] }
                    : styles.none,
                  { backgroundColor: pocket.planSegmentBill },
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

/**
 * The everyday lines as tiles in their group's colour: a tap files the
 * purchase there. The last one makes a line, when none fits.
 */
export function LineTiles({
  chips,
  onPick,
  onNew,
}: {
  chips: readonly PointChipView[];
  onPick: (chip: PointChipView) => void;
  onNew: () => void;
}) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  // At large text a half-width tile cut the line's name and its amount
  // (_reste 155.._ at 2.0): one a row from Clôture's own threshold.
  const one = Math.round(fontScale * 100) >= lock.ratio.twoARowAt * 100;
  const name = textStyle("titleSmall");
  const small = objectTextStyle("caption");
  const plain = {
    container: theme.colors.surfaceContainerHigh,
    onContainer: theme.colors.onSurface,
  };
  return (
    <View style={styles.tilesBox}>
      <Text style={[small, { color: theme.pocket.pencil }]}>{P.fileIn}</Text>
      <View style={styles.tiles}>
        {chips.map((c) => {
          const tone = theme.group(c.color);
          return (
            <View
              key={c.lineId}
              style={[styles.tileCell, one && styles.tileCellWide]}
            >
              <ToneTile
                tone={tone}
                label={c.spoken}
                onPress={() => onPick(c)}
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
              </ToneTile>
            </View>
          );
        })}
        <View style={[styles.tileCell, one && styles.tileCellWide]}>
          <ToneTile
            tone={plain}
            label={P.newLine}
            onPress={onNew}
            testID="point-new-line"
          >
            <Icon name="add" size={size.iconDense} color={plain.onContainer} />
            <Text style={[name, styles.grow, { color: plain.onContainer }]}>
              {P.newLine}
            </Text>
          </ToneTile>
        </View>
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

/** _Novembre est terminé._ with _Clôturer novembre_, when a month ended in the week. */
export function MonthEnded({
  text,
  action,
  onPress,
}: {
  text: string;
  action: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.ended, { backgroundColor: colors.surfaceContainerLow }]}
    >
      <Text
        style={[
          textStyle("bodyLarge"),
          styles.endedText,
          { color: colors.onSurface },
        ]}
      >
        {text}
      </Text>
      <Button variant="text" label={action} onPress={onPress} />
    </View>
  );
}

/** The day read: its purchases with their line, _à ranger_ or _hors plan_. */
export function DayPurchases({
  day,
  rows,
  onOpen,
  onMenu,
  onDelete,
}: {
  /** The day read: another one's are other rows. */
  day: string;
  rows: readonly DayPurchase[];
  /** Its operation. */
  onOpen: (id: Id) => void;
  /** A row's menu opens: what it does can settle the row's question. */
  onMenu: () => void;
  /** _Supprimer_, there. */
  onDelete: (id: Id) => void;
}) {
  const { pocket } = useTheme();
  return (
    <RowMotion scope={day}>
      {rows.length === 0 ? (
        <Text
          key="none"
          style={[textStyle("bodyMedium"), { color: pocket.pencil }]}
        >
          {P.nothingSpent}
        </Text>
      ) : (
        rows.map((r) => (
          <PurchaseRow
            key={r.id}
            row={r}
            onOpen={() => onOpen(r.id)}
            onMenu={onMenu}
            onDelete={() => onDelete(r.id)}
          />
        ))
      )}
    </RowMotion>
  );
}

type DayPurchase = {
  id: Id;
  name: string;
  tag: string | null;
  amount: Cents;
};

/** A press opens its operation; a hold, the operation's menu. */
function PurchaseRow({
  row: r,
  onOpen,
  onMenu,
  onDelete,
}: {
  row: DayPurchase;
  onOpen: () => void;
  onMenu: () => void;
  onDelete: () => void;
}) {
  const { colors, pocket } = useTheme();
  const money = amountTextStyle("body", "real");
  const [menu, setMenu] = useState(false);
  const close = useCallback(() => setMenu(false), []);
  const open = () => {
    onMenu();
    setMenu(true);
  };
  return (
    <View>
      <RingPressable
        ring={{ radius: corner.small, inside: true }}
        accessibilityRole="button"
        onPress={onOpen}
        onLongPress={() => {
          haptic("longPress");
          open();
        }}
        accessibilityActions={[{ name: "menu", label: COMPTES_COPY.actions }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "menu") open();
        }}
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
      </RingPressable>
      {menu ? (
        <OperationMenu
          id={r.id}
          anchor={ROW_MENU}
          onDelete={onDelete}
          onClose={close}
        />
      ) : null}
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
  onTicket: (ticket: TicketView) => void;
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
        onTicket={onTicket}
        onChoice={onTicket}
        onAll={onAll}
      />
      {remain ? (
        <CrossFade value={remain.text} quiet>
          <MoneyInText
            accessibilityLabel={remain.spoken}
            style={[small, { color: pocket.pencil }]}
          >
            {remain.text}
          </MoneyInText>
        </CrossFade>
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
  close: { alignSelf: "flex-start" },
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
  tileCellWide: { width: "100%" },
  center: { alignItems: "center" },
  section: { gap: space[2] },
  sectionHead: { flexDirection: "row", alignItems: "baseline", gap: space[2] },
  ended: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: space[4],
    borderRadius: corner.large,
    paddingVertical: space[2],
    paddingLeft: space[4],
    paddingRight: space[2],
  },
  endedText: { flexGrow: 1, flexShrink: 1 },
  row: {
    minHeight: size.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    borderBottomWidth: size.hairline,
  },
  next: { gap: space[2] },
});
