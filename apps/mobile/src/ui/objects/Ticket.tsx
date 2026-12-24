// A dated payment as something torn off on its day (pocket-objects § Ticket):
// the day on a stub in its group's colour, the name and the amount under the
// perforation. Payments of one day are one strip. The row scrolls sideways
// and ends on an outlined ticket that opens the months to come. Pressed, a
// ticket shows its ripple and stays in place (`home.objects.press`). With
// nothing ahead a block says so in the row's place, and they give way to each
// other: after the person's own change on one spring, once the last ticket has
// left its strip; after a sync's, or in reduced motion, in one fade.
import {
  OBJECTS_COPY,
  type TicketChoice,
  type TicketDay,
  type TicketsView,
  type TicketView,
} from "@pocket/shared";
import { corner, lock, motion, size, space, type } from "@pocket/tokens";
import { useEffect, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, { Line } from "react-native-svg";
import { amountTextStyle, heroFamily, textStyle } from "../fonts";
import { EXIT } from "../motion";
import { ownChangeNow } from "../own-change";
import { widenSeparators } from "../pocket/MoneyText";
import { CrossFade } from "../system/CrossFade";
import { Icon, type SymbolName } from "../system/Icon";
import { useLastShown } from "../system/last-shown";
import { ScrollPress } from "../system/Pressable";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { useScreenShown } from "../system/screen-shown";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { objectTextStyle } from "./object-type";
import { Unfold } from "./Unfold";

const ICON = lock.size.objectIcon;
const STATUS_ICON = lock.size.ticketStatusIcon;
const HOLE = size.ticketPerforation;
/** _Voir les mois à venir_ never leaves "venir" alone on a line (FH-12). */
const allMonthsLabel = OBJECTS_COPY.allMonths.replace(
  "à venir",
  "à\u00A0venir",
);

export type TicketsProps = {
  view: TicketsView;
  onTicket: (ticket: TicketView) => void;
  /** _Valider_ from TalkBack's menu, as the same choice in its sheet. */
  onChoice: (ticket: TicketView, choice: TicketChoice) => void;
  /** _Voir les mois à venir_. */
  onAll: () => void;
  /** How far the row reaches past the page's own margins. */
  bleed?: number;
};

export function Tickets(props: TicketsProps) {
  const { empty, from, fades, skips, onReady } = useEmpty(
    Boolean(props.view.nothing) && props.view.days.length === 0,
  );
  return (
    <CrossFade value={fades} scope={skips} quiet>
      <Unfold open={empty || from} waits={empty !== from} onReady={onReady}>
        <Nothing view={props.view} onAll={props.onAll} />
      </Unfold>
      <Unfold open={!empty || !from} waits={empty !== from} onReady={onReady}>
        <Strip {...props} />
      </Unfold>
    </CrossFade>
  );
}

/**
 * Whether the block shows. After the person's own change the last ticket
 * leaves first; any other change is counted, to fade (`fades`) or, out of
 * sight, to be there at rest (`skips`). `from`: what showed, until the
 * other has its size and both can start at once. A frame apart, what is under
 * them would go up, then down.
 */
function useEmpty(none: boolean) {
  const { focused } = useScreenShown();
  const reduced = useReducedMotion();
  const [shown, setShown] = useState({
    of: none,
    empty: none,
    from: none,
    fades: 0,
    skips: 0,
  });
  if (shown.of !== none) {
    const moves = focused && !reduced && ownChangeNow();
    setShown({
      of: none,
      empty: none && moves ? shown.empty : none,
      from: moves ? shown.from : none,
      fades: shown.fades + (moves ? 0 : 1),
      skips: shown.skips + (focused ? 0 : 1),
    });
  }
  const leaving = shown.of !== shown.empty;
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(
      () => setShown((s) => ({ ...s, empty: s.of })),
      EXIT.duration,
    );
    return () => clearTimeout(timer);
  }, [leaving]);
  const onReady = () => setShown((s) => ({ ...s, from: s.empty }));
  return { ...shown, onReady };
}

/**
 * FH-12: nothing ahead is one composed block, the sentence inside the
 * outlined tile with its link, not a bare line above a lone tile.
 */
function Nothing({ view, onAll }: Pick<TicketsProps, "view" | "onAll">) {
  const { colors, pocket } = useTheme();
  // Its words until it is gone.
  const nothing = useLastShown(view.nothing, view.nothing !== null);
  return (
    <RingPressable
      ring={{ radius: corner.medium, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={`${nothing}. ${OBJECTS_COPY.allMonths}`}
      android_ripple={ripple(colors.primary)}
      onPress={onAll}
      style={[
        styles.ticket,
        styles.all,
        styles.allEmpty,
        { borderColor: colors.outlineVariant },
      ]}
    >
      <Text
        style={[
          textStyle("bodyLarge"),
          { color: pocket.pencil, textAlign: "center" },
        ]}
      >
        {nothing}
      </Text>
      <Icon name="calendar_view_month" color={colors.primary} />
      <Text style={[styles.allText, { color: colors.primary }]}>
        {allMonthsLabel}
      </Text>
    </RingPressable>
  );
}

function Strip({
  view,
  onTicket,
  onChoice,
  onAll,
  bleed = space[4],
}: TicketsProps) {
  const { colors } = useTheme();
  const width = useTicketWidth();
  return (
    <ScrollPress>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -bleed }}
        contentContainerStyle={[styles.row, { paddingHorizontal: bleed }]}
      >
        <RowMotion scope="" across gap={size.objectGap}>
          {view.days.map((day) => (
            <Day
              key={day.day}
              day={day}
              onTicket={onTicket}
              onChoice={onChoice}
            />
          ))}
        </RowMotion>
        <RingPressable
          ring={{ radius: corner.medium, inside: true }}
          accessibilityRole="button"
          accessibilityLabel={OBJECTS_COPY.allMonths}
          android_ripple={ripple(colors.primary)}
          onPress={onAll}
          style={[
            styles.ticket,
            styles.all,
            { width },
            { borderColor: colors.outlineVariant },
          ]}
        >
          <Icon name="calendar_view_month" color={colors.primary} />
          <Text style={[styles.allText, { color: colors.primary }]}>
            {allMonthsLabel}
          </Text>
        </RingPressable>
      </ScrollView>
    </ScrollPress>
  );
}

/** A ticket is as much wider as the text is larger: its day stays on one line. */
const useTicketWidth = () =>
  size.ticket * Math.max(1, useWindowDimensions().fontScale);

const ripple = (color: string) => ({
  color: withOpacity(color, motion.stateLayer.pressed),
  foreground: true,
});

function Day({
  day,
  onTicket,
  onChoice,
}: { day: TicketDay } & Pick<TicketsProps, "onTicket" | "onChoice">) {
  return (
    <View style={styles.day}>
      <RowMotion scope="" across>
        {day.tickets.map((ticket, i) => (
          <Ticket
            key={ticket.id}
            view={ticket}
            date={
              i === 0
                ? { number: day.number, small: day.month ?? day.weekday }
                : null
            }
            first={i === 0}
            last={i === day.tickets.length - 1}
            onPress={() => onTicket(ticket)}
            onChoice={(choice) => onChoice(ticket, choice)}
          />
        ))}
      </RowMotion>
    </View>
  );
}

/** What a ticket shows: Home's tickets, or À venir's changes (no sheet). */
export type TicketFace = Pick<
  TicketView,
  "name" | "icon" | "color" | "amount" | "spoken"
> &
  Partial<Pick<TicketView, "status" | "statusIcon" | "sheet">>;

/**
 * On the stub: _20_ large, _mars_ (or _mar._) small under it. With no day
 * (`number` null), _en janvier_ alone, small.
 */
export type TicketDate = { number: string | null; small: string };

/**
 * A ticket with a sheet (Home's) answers TalkBack's _Valider_ through
 * `onChoice`, required; one without (À venir's _Ce qui change_) has no
 * choice to make and needs none (audit RA-04).
 */
type TicketChoices =
  | {
      view: TicketFace & Pick<TicketView, "sheet">;
      /** What TalkBack's menu chose: _Valider_, on a ticket that waits. */
      onChoice: (choice: TicketChoice) => void;
    }
  | {
      view: TicketFace & { sheet?: undefined };
      onChoice?: (choice: TicketChoice) => void;
    };

export type TicketProps = TicketChoices & {
  /** On the stub; null on a day's next tickets. */
  date: TicketDate | null;
  /**
   * A pencil line in the status's place: why the payment is there
   * (À venir's _Ce qui change_: _hausse annuelle_).
   */
  reason?: string;
  /** Its place in the day's strip: only the strip's ends are round. */
  first?: boolean;
  last?: boolean;
  onPress: () => void;
};

export function Ticket({
  view,
  date,
  first = true,
  last = true,
  reason,
  onPress,
  onChoice,
}: TicketProps) {
  const theme = useTheme();
  const { colors, pocket, highContrast } = theme;
  const group = theme.group(view.color);
  const amount = amountTextStyle("ticket", "planned");
  const width = useTicketWidth();
  const [stub, setStub] = useState<number>(size.ticketStub);
  const validate = view.sheet?.choices.find((c) => c.kind === "validate");
  return (
    <RingPressable
      ring={{ radius: corner.medium, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={view.spoken}
      accessibilityActions={
        validate && [{ name: validate.kind, label: validate.label }]
      }
      onAccessibilityAction={(e) => {
        if (validate && e.nativeEvent.actionName === validate.kind)
          onChoice?.(validate);
      }}
      android_ripple={ripple(colors.onSurface)}
      onPress={onPress}
      style={[
        styles.ticket,
        { width, backgroundColor: pocket.slip },
        !first && styles.joinedStart,
        !last && styles.joinedEnd,
        highContrast && {
          borderWidth: size.fieldBorder,
          borderColor: pocket.pencilLine,
        },
      ]}
    >
      <View
        onLayout={(e) => setStub(e.nativeEvent.layout.height)}
        style={[styles.stub, { backgroundColor: group.fill }]}
      >
        {date ? (
          <>
            {date.number === null ? null : (
              <Text style={[styles.number, { color: colors.onSurface }]}>
                {date.number}
              </Text>
            )}
            <Text
              style={[
                styles.small,
                date.number === null && styles.alone,
                { color: colors.onSurface },
              ]}
            >
              {date.small}
            </Text>
          </>
        ) : null}
        <View style={styles.icon}>
          <Icon
            name={view.icon as SymbolName}
            size={ICON}
            color={colors.onSurface}
          />
        </View>
      </View>
      <View style={styles.body}>
        <Text style={[styles.name, { color: colors.onSurface }]}>
          {view.name}
        </Text>
        <CrossFade value={view.amount}>
          <Text style={[amount, { color: pocket.pencil }]}>
            {widenSeparators(view.amount, amount)}
          </Text>
        </CrossFade>
        {reason ? (
          <Text style={[styles.statusText, { color: pocket.pencil }]}>
            {reason}
          </Text>
        ) : view.status ? (
          <View style={styles.status}>
            {view.statusIcon ? (
              <Icon
                name={view.statusIcon}
                size={STATUS_ICON}
                color={pocket.pencil}
              />
            ) : null}
            <Text style={[styles.statusText, { color: pocket.pencil }]}>
              {view.status}
            </Text>
          </View>
        ) : null}
      </View>
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={StyleSheet.absoluteFill}
      >
        {first ? (
          <Hole side="left" at={stub} />
        ) : (
          <Tear color={colors.surface} />
        )}
        {last ? <Hole side="right" at={stub} /> : null}
      </View>
    </RingPressable>
  );
}

/** Half a circle in the page's colour, where the stub meets the body. */
function Hole({ side, at }: { side: "left" | "right"; at: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.hole,
        {
          [side]: -HOLE,
          top: at - HOLE,
          backgroundColor: colors.surface,
        },
      ]}
    />
  );
}

/** Between two tickets of one day. */
function Tear({ color }: { color: string }) {
  return (
    <View style={styles.tear}>
      <Svg width="100%" height="100%">
        <Line
          x1={0}
          y1={0}
          x2={0}
          y2="100%"
          stroke={color}
          strokeWidth={lock.size.ticketHole}
          strokeDasharray={[4, 4]}
        />
      </Svg>
    </View>
  );
}

const DATE = type.amount.ticketDate;

const styles = StyleSheet.create({
  row: { gap: size.objectGap, paddingVertical: space.half },
  day: { flexDirection: "row" },
  ticket: {
    borderRadius: corner.medium,
    overflow: "hidden",
  },
  joinedStart: { borderTopLeftRadius: 0, borderBottomLeftRadius: 0 },
  joinedEnd: { borderTopRightRadius: 0, borderBottomRightRadius: 0 },
  stub: {
    flexDirection: "row",
    alignItems: "center",
    gap: lock.space.gap,
    minHeight: size.ticketStub,
    paddingHorizontal: space[3],
  },
  number: {
    fontFamily: heroFamily("real"),
    fontSize: DATE.fontSize,
    lineHeight: DATE.lineHeight,
    letterSpacing: DATE.letterSpacing,
  },
  // The lock's `.stub small`: 14 / 18, 500, on the stub's foot.
  small: {
    ...textStyle("labelLarge"),
    alignSelf: "flex-end",
    marginBottom: lock.space.ticketGap,
    lineHeight: lock.lineHeight.tight,
  },
  // No day beside it: a long month wraps before the icon.
  alone: { flexShrink: 1 },
  icon: { marginLeft: "auto", opacity: lock.opacity.ticketIcon },
  body: {
    flexGrow: 1,
    minHeight: lock.size.ticketBody,
    padding: space[3],
  },
  // The lock's `.tkb > span`: 15 / 19, between the object roles.
  name: {
    ...textStyle("bodyLarge"),
    flexGrow: 1,
    fontSize: lock.fontSize.ticketName,
    lineHeight: lock.lineHeight.ticketName,
  },
  status: { flexDirection: "row", alignItems: "center", gap: lock.space.tight },
  statusText: { ...objectTextStyle("captionLoose"), flexShrink: 1 },
  hole: {
    position: "absolute",
    width: 2 * HOLE,
    height: 2 * HOLE,
    borderRadius: HOLE,
  },
  tear: {
    position: "absolute",
    left: 0,
    top: lock.space.inner,
    bottom: lock.space.inner,
    width: space.half,
  },
  all: {
    minHeight: lock.size.ticketTall,
    borderWidth: size.fieldBorder,
    alignItems: "center",
    justifyContent: "center",
    gap: space["1half"],
    padding: space[3],
  },
  allEmpty: { minHeight: undefined, paddingVertical: space[4] },
  allText: { ...objectTextStyle("label"), textAlign: "center" },
});
