import {
  type Cents,
  capitalize,
  type Group,
  type Line,
  type LineKind,
  lineIcon,
  type MonthKey,
  monthWords,
  PLAN_CHANGES_SHOWN,
  type PlanBoard,
  type PlanChange,
  type PlanCluster,
  REPORTS_COPY,
  spokenMoney,
} from "@pocket/shared";
import { corner, motion, objectType, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { aheadOrigin } from "../ahead/open-month";
import { type DiscoveryPlace, DiscoverySeat } from "../discover/DiscoverySeat";
import { textStyle } from "../fonts";
import { timingFor } from "../motion";
import { MouthSlip } from "../objects/MouthSlip";
import { Pocket } from "../objects/Pocket";
import { PocketFigure } from "../objects/PocketFigure";
import { SourceBar } from "../objects/SpendingBar";
import { Unfold } from "../objects/Unfold";
import { MoneyInText } from "../pocket/MoneyInText";
import { Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { CrossFade } from "../system/CrossFade";
import { FormSheet } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import {
  type MenuItem,
  type MenuSection,
  OverflowMenu,
} from "../system/OverflowMenu";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { screenTransitions } from "../system/snackbar/transition";
import { useCount } from "../system/useCount";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { euros, monthLabel } from "./board-data";
import { bandSpoken, changeSpoken } from "./board-spoken";
import { boardStyle, boardRing as ring } from "./board-style";
import { bandPlaces } from "./choreography";
import { notStartedYet, PLAN_COPY } from "./copy";
import { laterLines } from "./later-lines";
import { PlanBar } from "./PlanBar";
import { limitWords, PlanSplit } from "./PlanSplit";
import type { Saved } from "./shown-board";

/** The saved outline holds, then goes: twice the count (plan.save, 17 Dec). */
const OUTLINE = timingFor({
  duration: motion.budget.plan * 2,
  easing: motion.web.exit.easing,
});
type Menu = (group: Group, line?: Line) => (MenuSection | MenuItem[])[];

/** The pots at hand, for a savings line's icon (FY-04). */
type Pots = readonly { id: string; icon: string }[];

/**
 * A line's editor, on the month Plan shows unless `month` names another:
 * that one goes in the address, so Back finds Plan as it was left.
 */
export function openLine(
  id: string,
  { proposed, month }: { proposed?: number; month?: MonthKey } = {},
) {
  router.push({
    pathname: "/plan/line/[id]",
    params: {
      id,
      ...(proposed === undefined ? {} : { proposed: String(proposed) }),
      ...(month && { month }),
    },
  });
}

// A local return owns both the count and the saved outline. Other store
// changes cross-fade the figure and never replay a confirmation.
function Margin({
  amount,
  color,
  saved,
  saves,
  figure,
}: {
  amount: number;
  color: string;
  saved: Saved;
  saves: number;
  figure: RefObject<HostInstance | null>;
}) {
  const shown = useCount(amount, saved, saved !== null);
  return (
    <View
      ref={figure}
      accessible
      accessibilityLabel={`${amount < 0 ? PLAN_COPY.short : PLAN_COPY.margin}, ${spokenMoney(Math.abs(amount), { centsMode: "always" })}`}
    >
      <CrossFade value={amount < 0 ? 0 : 1} scope={saves} quiet>
        <Text style={[textStyle("titleMedium"), { color }]}>
          {amount < 0 ? PLAN_COPY.short : PLAN_COPY.margin}
        </Text>
      </CrossFade>
      {/* A save counts it (another `scope`), anything else fades it. */}
      <CrossFade value={amount} scope={saves} quiet>
        <PocketFigure
          cents={Math.abs(shown) as Cents}
          kind="planned"
          color={color}
        />
      </CrossFade>
    </View>
  );
}

function Overview({
  board,
  month,
  current,
  saved,
  saves,
  own,
  jump,
  go,
  cover,
  discovery,
}: {
  board: PlanBoard;
  month: MonthKey;
  current: MonthKey;
  saved: Saved;
  saves: number;
  own: boolean;
  jump: (kind: LineKind) => void;
  go: (month: MonthKey) => void;
  cover: () => void;
  discovery?: DiscoveryPlace;
}) {
  const { pocket } = useTheme();
  const figure = useRef<HostInstance | null>(null);
  const {
    short,
    pocket: { marker, margin, slices },
  } = board;
  const future = month > current;
  const now = short?.month === month;
  const canCover = board.cover.length > 0;
  const slip =
    short && month >= current ? (
      <View
        style={[boardStyle.slip, styles.slip, { backgroundColor: pocket.slip }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[textStyle("titleMedium"), { color: pocket.ink }]}>
            {now
              ? PLAN_COPY.tooTightNow
              : PLAN_COPY.tooTight(capitalize(monthLabel(short.month)))}
          </Text>
          <MoneyInText
            style={[textStyle("bodyMedium"), { color: pocket.pencil }]}
          >
            {!now
              ? PLAN_COPY.missing(euros(-short.margin))
              : canCover
                ? PLAN_COPY.takeFromAnother
                : PLAN_COPY.adjustPlan}
          </MoneyInText>
        </View>
        <Button
          variant="tonal"
          object
          label={now && canCover ? PLAN_COPY.choose : PLAN_COPY.see}
          // With no line to take it from, only the money in can grow.
          onPress={
            !now
              ? () => go(short.month)
              : canCover
                ? cover
                : () => jump("income")
          }
        />
      </View>
    ) : null;
  const color = future
    ? pocket.ink
    : month === current
      ? pocket.onBrand
      : pocket.onPast;
  return (
    <Pocket
      month={future ? "future" : month === current ? "current" : "past"}
      slips={
        <>
          <MouthSlip scope={month} own={own}>
            {slip}
          </MouthSlip>
          <DiscoverySeat busy={Boolean(slip)}>
            {discovery?.(figure)}
          </DiscoverySeat>
        </>
      }
      pages={[
        {
          name: PLAN_COPY.margin,
          key: "margin",
          content: (
            <View style={boardStyle.inside}>
              <Margin
                amount={margin}
                color={color}
                saved={saved}
                saves={saves}
                figure={figure}
              />
              {board.pocket.opening !== 0 ? (
                <MoneyInText style={[textStyle("bodyMedium"), { color }]}>
                  {PLAN_COPY.openingOn(euros(board.pocket.opening, true))}
                </MoneyInText>
              ) : null}
              {slices.length ? (
                <PlanSplit
                  slices={slices}
                  marker={marker}
                  limit={limitWords(board.pocket.opening)}
                  month={
                    future ? "future" : month === current ? "current" : "past"
                  }
                  animate={!!saved}
                  jump={jump}
                />
              ) : (
                <Text
                  style={[
                    textStyle("bodyLarge"),
                    { marginTop: space[2], color },
                  ]}
                >
                  {PLAN_COPY.startWithIncome}
                </Text>
              )}
            </View>
          ),
        },
      ]}
    />
  );
}

function Bar({
  group,
  row,
  amount,
  level,
  expanded,
  count,
  first,
  last,
  saved,
  own,
  focusTarget,
  future,
  menu,
  pots,
  onPress,
}: {
  group: Group;
  row?: PlanCluster["rows"][number];
  amount: number;
  level: number;
  expanded?: boolean;
  count?: number;
  first: boolean;
  last: boolean;
  saved: Saved;
  own: boolean;
  focusTarget?: RefObject<HostInstance | null>;
  future: boolean;
  menu: Menu;
  /** A savings line without its own icon shows its pot's (FY-04). */
  pots?: Pots;
  onPress: () => void;
}) {
  const { pocket } = useTheme();
  const [open, setOpen] = useState(false);
  const mark = useSharedValue(0);
  const selected = saved?.id === row?.line.id && row !== undefined;
  useEffect(() => {
    if (!selected) {
      mark.value = 0;
      return;
    }
    mark.value = 1;
    mark.value = withTiming(0, OUTLINE);
  }, [selected, mark]);
  const outline = useAnimatedStyle(() => ({ opacity: mark.value }));
  const name = row?.line.name ?? group.name;
  const hint = row?.hint ?? (count ? PLAN_COPY.lines(count) : null);
  return (
    <View>
      <PlanBar
        focusTarget={focusTarget}
        // A line's own icon on its group's colour (D14.6).
        group={
          row ? { ...group, icon: lineIcon(row.line, group, pots) } : group
        }
        name={name}
        hint={hint}
        amount={euros(amount)}
        spoken={
          row?.spoken ??
          `${name}, ${hint}, ${spokenMoney(amount as Cents, { planned: true })}`
        }
        level={level}
        first={first}
        last={last}
        outline={row?.outline}
        future={future}
        expanded={expanded}
        own={own}
        onPress={onPress}
        onLongPress={
          group.archivedAt === null ? () => setOpen(true) : undefined
        }
      >
        {selected ? (
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              outline,
              styles.saved,
              { borderColor: pocket.action },
            ]}
          />
        ) : null}
      </PlanBar>
      {open ? (
        <OverflowMenu
          open
          onClose={() => setOpen(false)}
          anchor={{ right: 0, top: size.touchTarget, width: size.touchTarget }}
          groups={menu(group, row?.line)}
        />
      ) : null}
    </View>
  );
}

function Cluster({
  cluster,
  month,
  saved,
  own,
  savedRow,
  future,
  menu,
  reduced,
  pots,
}: {
  cluster: PlanCluster;
  month: MonthKey;
  saved: Saved;
  own: boolean;
  savedRow: RefObject<HostInstance | null>;
  future: boolean;
  menu: Menu;
  reduced: boolean;
  pots?: Pots;
}) {
  const { group, total, rows, foldable } = cluster;
  const [expanded, setExpanded] = useState(false);
  // A line more or less can fold a group's rows under a header, or bring them
  // out. The person's own: one opens as the other closes, on one spring. A
  // sync's: the cluster as it was fades out over the new one.
  const [{ was, synced }, setWas] = useState({ was: foldable, synced: 0 });
  if (was !== foldable)
    setWas({ was: foldable, synced: own ? synced : synced + 1 });
  return (
    <CrossFade value={synced} quiet>
      <Unfold open={foldable}>
        <Bar
          group={group}
          level={cluster.ratio}
          amount={total}
          count={rows.length}
          first
          last={!expanded}
          expanded={expanded}
          saved={saved}
          own={own}
          future={future}
          menu={menu}
          onPress={() => setExpanded(!expanded)}
        />
      </Unfold>
      <Unfold open={!foldable || expanded}>
        <View
          style={{
            gap: space.half,
            paddingTop: foldable ? space.half : 0,
            paddingLeft: foldable ? space[4] + space.half : 0,
          }}
        >
          <RowMotion scope={month} gap={space.half} own={own}>
            {rows.map((row, i) => (
              <Bar
                key={row.line.id}
                group={group}
                row={row}
                amount={row.amount}
                first={!foldable && i === 0}
                last={i === rows.length - 1}
                level={foldable ? row.amount / Math.max(1, total) : row.ratio}
                future={future}
                saved={reduced ? null : saved}
                own={own}
                focusTarget={saved?.id === row.line.id ? savedRow : undefined}
                menu={menu}
                pots={pots}
                onPress={() => openLine(row.line.id)}
              />
            ))}
          </RowMotion>
        </View>
      </Unfold>
    </CrossFade>
  );
}

function Projection({
  board,
  month,
  own,
  go,
}: {
  board: PlanBoard;
  month: MonthKey;
  own: boolean;
  go: (m: MonthKey) => void;
}) {
  const { pocket } = useTheme();
  const [all, setAll] = useState(false);
  const rest = board.changes.slice(PLAN_CHANGES_SHOWN);
  const changeRow = (change: PlanChange, i: number) => {
    const again = board.changes[i - 1]?.month === change.month;
    return (
      <RingPressable
        key={change.line.id + change.month + change.hint}
        ring={ring}
        accessibilityRole="button"
        accessibilityLabel={changeSpoken(change)}
        style={[
          styles.row,
          {
            borderTopWidth: !i || again ? 0 : StyleSheet.hairlineWidth,
            borderColor: pocket.divider,
          },
        ]}
        onPress={() => openLine(change.line.id, { month: change.month })}
      >
        <Text
          style={[
            textStyle("bodyMedium"),
            { width: monthColumn, color: pocket.pencil },
          ]}
        >
          {again ? "" : monthLabel(change.month, true)}
        </Text>
        <View style={{ flex: 1 }}>
          <Text style={[textStyle("bodyLarge"), { color: pocket.ink }]}>
            {change.line.name}
          </Text>
          {change.hint ? (
            <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
              {change.hint}
            </Text>
          ) : null}
        </View>
        <CrossFade value={change.amountLabel} align="end" own={own}>
          <MoneyInText style={[boardStyle.money, { color: pocket.pencil }]}>
            {change.amountLabel}
          </MoneyInText>
        </CrossFade>
      </RingPressable>
    );
  };
  return (
    <View style={{ marginTop: space[4] + space.half }}>
      <RingPressable
        accessibilityRole="button"
        accessibilityLabel={PLAN_COPY.openAhead}
        ring={ring}
        style={styles.row}
        onPress={() => {
          aheadOrigin.set(null);
          router.setParams({ view: "ahead" });
        }}
      >
        <Text style={[boardStyle.title, { color: pocket.ink }]}>
          {PLAN_COPY.monthByMonth}
        </Text>
        <Icon
          name="chevron_right"
          size={size.iconInline}
          color={pocket.pencil}
        />
      </RingPressable>
      <CrossFade value={board.caption} quiet>
        <Text style={[textStyle("bodyLarge"), { color: pocket.pencil }]}>
          {board.caption}
        </Text>
      </CrossFade>
      <View style={styles.months}>
        {board.months.map((p) => (
          <RingPressable
            key={p.month}
            accessibilityLabel={p.spoken}
            accessibilityRole="button"
            accessibilityState={{ selected: p.month === month }}
            ring={ring}
            onPress={() => go(p.month)}
            style={styles.column}
          >
            <View
              style={[
                styles.stick,
                p.margin < 0
                  ? {
                      height: stickHeight,
                      borderWidth: size.strokeObject,
                      borderStyle: "dashed",
                      borderColor: pocket.pencilLine,
                    }
                  : {
                      height: Math.max(sliceLeast, stickHeight * p.ratio),
                      backgroundColor:
                        p.month === month
                          ? pocket.action
                          : withOpacity(pocket.action, 0.26),
                    },
              ]}
            />
            <Text
              style={[
                boardStyle.caption,
                { color: p.month === month ? pocket.ink : pocket.pencil },
              ]}
            >
              {p.label}
            </Text>
          </RingPressable>
        ))}
      </View>
      <RowMotion scope={month} own={own}>
        {board.changes.length ? (
          <Text
            key="title"
            accessibilityRole="header"
            style={[
              textStyle("titleMedium"),
              { marginTop: space[5], color: pocket.ink },
            ]}
          >
            {PLAN_COPY.changes}
          </Text>
        ) : null}
        {board.changes.slice(0, PLAN_CHANGES_SHOWN).map(changeRow)}
      </RowMotion>
      {rest.length ? (
        <>
          <Unfold open={all}>
            <RowMotion scope={month} own={own}>
              {rest.map((change, i) =>
                changeRow(change, PLAN_CHANGES_SHOWN + i),
              )}
            </RowMotion>
          </Unfold>
          <Button
            variant="text"
            flush="start"
            label={all ? PLAN_COPY.seeLess : PLAN_COPY.seeAll}
            expanded={all}
            onPress={() => setAll(!all)}
          />
        </>
      ) : null}
      <View
        style={{
          marginTop: space[3] + space.half,
          paddingTop: space["1half"],
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: pocket.divider,
        }}
      >
        {(
          [
            ["autorenew", PLAN_COPY.subscriptions, "/subscriptions"],
            // Rapports opens from Plan on Android (D14.2), a view of the tab.
            ["inventory_2", PLAN_COPY.archivedLines, "/plan/archived"],
            ["bar_chart", REPORTS_COPY.title, "/reports"],
          ] as const
        ).map(([icon, label, path]) => (
          <RingPressable
            key={path}
            ring={ring}
            accessibilityRole="button"
            style={styles.row}
            onPress={() =>
              path === "/subscriptions"
                ? router.setParams({ view: "subscriptions" })
                : path === "/reports"
                  ? router.setParams({ view: "reports" })
                  : router.push(path)
            }
          >
            <Icon name={icon} size={size.iconDense} color={pocket.pencil} />
            <Text
              style={[textStyle("bodyLarge"), { color: pocket.ink, flex: 1 }]}
            >
              {label}
            </Text>
            <Icon
              name="chevron_right"
              size={size.iconInline}
              color={pocket.pencil}
            />
          </RingPressable>
        ))}
      </View>
    </View>
  );
}

/**
 * _2 lignes ne commencent qu’en mars_: pressed, it leaves and they open in
 * its place, TalkBack on the first. Another month says it again.
 */
function LaterLines({
  lines,
  month,
  current,
  own,
}: {
  lines: readonly Line[];
  month: MonthKey;
  current: MonthKey;
  own: boolean;
}) {
  const { pocket } = useTheme();
  const [openIn, setOpenIn] = useState<MonthKey | null>(null);
  const first = useRef<HostInstance>(null);
  const later = laterLines(lines, month);
  const open = openIn === month;
  return (
    <View>
      <Reveal open={!!later && !open}>
        {later ? (
          <Button
            variant="text"
            flush="start"
            label={notStartedYet(later.count, monthWords(later.from, current))}
            onPress={() => setOpenIn(month)}
            style={styles.later}
          />
        ) : null}
      </Reveal>
      <Unfold
        open={!!later && open}
        onOpened={() => {
          if (first.current)
            AccessibilityInfo.sendAccessibilityEvent(first.current, "focus");
        }}
      >
        <View style={styles.later}>
          <RowMotion scope={month} own={own}>
            {later?.lines.map(({ line, from }, i) => {
              const says = `${line.name} · ${monthWords(from, current)}`;
              return (
                <RingPressable
                  key={line.id}
                  ref={i === 0 ? first : undefined}
                  ring={ring}
                  accessibilityRole="button"
                  accessibilityLabel={says}
                  style={styles.row}
                  onPress={() => openLine(line.id, { month: from })}
                >
                  <Text style={[textStyle("bodyLarge"), { color: pocket.ink }]}>
                    {says}
                  </Text>
                </RingPressable>
              );
            })}
          </RowMotion>
        </View>
      </Unfold>
    </View>
  );
}

export function Board({
  board,
  month,
  current,
  groups,
  lines,
  saved,
  saves,
  own,
  choose,
  scroll,
  add,
  menu,
  pots,
  discovery,
  children,
}: {
  board: PlanBoard;
  month: MonthKey;
  current: MonthKey;
  groups: Group[];
  /** Every line of the plan: those that start later are told apart here. */
  lines: readonly Line[];
  saved: Saved;
  /** How many saves the board has shown (`useShownBoard`). */
  saves: number;
  /** The last change to the board is the person's own: it moves. */
  own: boolean;
  choose: (month: MonthKey) => void;
  scroll: RefObject<ScrollViewInstance | null>;
  add: (kind: LineKind) => void;
  menu: Menu;
  pots?: Pots;
  discovery?: DiscoveryPlace;
  children?: ReactNode;
}) {
  const { pocket } = useTheme();
  const reduced = useReducedMotion();
  const [cover, setCover] = useState(false);
  const targets = useRef(
    new Map<LineKind, { y: number; node?: HostInstance | null }>(),
  );
  const jump = (kind: LineKind) => {
    const target = targets.current.get(kind);
    if (!target) return;
    scroll.current?.scrollTo({ y: target.y, animated: !reduced });
    if (target.node)
      AccessibilityInfo.sendAccessibilityEvent(target.node, "focus");
  };
  const go = (m: MonthKey) => {
    if (m === month) scroll.current?.scrollTo({ y: 0, animated: !reduced });
    else {
      haptic("segmentTick");
      choose(m);
    }
  };
  const need = -board.pocket.margin;
  const mark = reduced ? null : saved;
  const savedRow = useRef<HostInstance>(null);
  useEffect(() => {
    if (!saved || !savedRow.current) return;
    // The native stack initially focuses the month heading. Wait for the
    // return to finish, then let TalkBack read the updated row once, even
    // when reduced motion suppresses the visual mark.
    let frame: number | undefined;
    const restore = () => {
      if (screenTransitions.get().name !== "(tabs)") return;
      unsubscribe();
      frame = requestAnimationFrame(() => {
        if (savedRow.current)
          AccessibilityInfo.sendAccessibilityEvent(savedRow.current, "focus");
      });
    };
    const unsubscribe = screenTransitions.subscribe(restore);
    restore();
    return () => {
      unsubscribe();
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [saved]);
  const bands = board.sections.filter(
    (section) => section.clusters.length > 0 || month >= current,
  );
  const places = bandPlaces(bands.map((band) => band.clusters.length));
  return (
    <>
      <Arrive index={0}>{children}</Arrive>
      <Arrive index={1}>
        <Overview
          board={board}
          month={month}
          current={current}
          saved={mark}
          saves={saves}
          own={own}
          jump={jump}
          go={go}
          cover={() => setCover(true)}
          discovery={discovery}
        />
      </Arrive>
      {bands.map((section, band) => {
        const place = places[band] ?? 0;
        return (
          <View
            key={section.kind}
            onLayout={(e) =>
              targets.current.set(section.kind, {
                ...targets.current.get(section.kind),
                y: e.nativeEvent.layout.y,
              })
            }
            style={{
              paddingTop: space[6] + space.half,
              gap: groupGap,
            }}
          >
            <Arrive index={place}>
              <View
                accessible
                accessibilityRole="header"
                accessibilityLabel={bandSpoken(section)}
                ref={(node) => {
                  targets.current.set(section.kind, {
                    y: targets.current.get(section.kind)?.y ?? 0,
                    node,
                  });
                }}
                style={[styles.row, styles.bandHead]}
              >
                <Text
                  style={[boardStyle.title, { color: pocket.ink, flex: 1 }]}
                >
                  {section.title}
                </Text>
                {section.clusters.length ? (
                  <CrossFade value={section.total} align="end" own={own}>
                    <MoneyInText
                      style={[styles.bandTotal, { color: pocket.pencil }]}
                    >
                      {euros(section.total)}
                    </MoneyInText>
                  </CrossFade>
                ) : null}
              </View>
            </Arrive>
            <RowMotion scope={month} gap={groupGap} own={own}>
              {section.clusters.map((cluster, i) => (
                <Arrive key={cluster.group.id} index={place + 1 + i}>
                  <Cluster
                    cluster={cluster}
                    month={month}
                    future={month > current}
                    menu={menu}
                    saved={saved}
                    own={own}
                    savedRow={savedRow}
                    reduced={reduced}
                    pots={pots}
                  />
                </Arrive>
              ))}
              {!section.clusters.length ? (
                <Arrive key="add" index={place + 1}>
                  <RingPressable
                    accessibilityRole="button"
                    ring={ring}
                    style={[styles.addBar, { borderColor: pocket.pencilLine }]}
                    onPress={() => add(section.kind)}
                  >
                    <Icon
                      name="add"
                      size={size.iconDense}
                      color={pocket.action}
                    />
                    <Text style={[boardStyle.label, { color: pocket.pencil }]}>
                      {section.emptyLabel}
                    </Text>
                  </RingPressable>
                </Arrive>
              ) : null}
            </RowMotion>
          </View>
        );
      })}
      {board.sections.some((s) => s.clusters.length) || board.changes.length ? (
        <Arrive index={places.at(-1) ?? 0}>
          {board.closed ? null : (
            <LaterLines
              lines={lines}
              month={month}
              current={current}
              own={own}
            />
          )}
          <Projection board={board} month={month} own={own} go={go} />
        </Arrive>
      ) : null}
      {cover && need > 0 && board.cover.length > 0 ? (
        <FormSheet
          title={PLAN_COPY.find(euros(need))}
          cross
          dirty={false}
          onClose={() => setCover(false)}
          action={() => null}
        >
          <Text
            style={[
              textStyle("bodyLarge"),
              { color: pocket.pencil, marginBottom: space[3] },
            ]}
          >
            {PLAN_COPY.whichLine}
          </Text>
          {board.cover.map((row) => {
            const group = groups.find((g) => g.id === row.line.groupId);
            return group ? (
              <SourceBar
                key={row.line.id}
                name={row.line.name}
                icon={lineIcon(row.line, group)}
                color={group.color}
                level={row.amount / Math.max(1, board.cover[0]?.amount ?? 0)}
                amount={euros(row.amount)}
                spoken={row.spoken}
                onPress={() => {
                  setCover(false);
                  openLine(row.line.id, {
                    proposed: Math.max(0, row.amount - row.carried - need),
                  });
                }}
              />
            ) : null;
          })}
        </FormSheet>
      ) : null}
    </>
  );
}

/** Between a band's title and its groups, and from one to the next. */
const groupGap = space["1half"] + size.hairline;
/** _Mois après mois_' sticks, 72 high at the most; none under 3. */
const stickHeight = space[16] + space[2];
const sliceLeast = space.half + size.hairline;
/** _Ce qui change_' month column. */
const monthColumn = space[16] - space[1];

const styles = StyleSheet.create({
  slip: { marginBottom: -space[4] },
  saved: {
    borderWidth: space.half + size.hairline,
    borderRadius: corner.small,
  },
  bandHead: {
    minHeight: space[6] + space.half + size.hairline,
    marginBottom: space.half + size.hairline,
  },
  bandTotal: {
    ...boardStyle.money,
    fontSize: objectType.sectionTitle.fontSize,
    lineHeight: objectType.sectionTitle.lineHeight,
  },
  addBar: {
    minHeight: size.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2] + space.half,
    paddingHorizontal: space[3],
    paddingVertical: space[1] + size.hairline,
    borderRadius: corner.small,
    borderStyle: "dashed",
    borderWidth: size.strokeObject,
  },
  later: { marginTop: space[6] },
  row: {
    minHeight: size.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
  },
  months: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginTop: space[3],
    marginHorizontal: -sliceLeast,
  },
  column: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    minHeight: stickHeight + space[5] + space.half,
    paddingHorizontal: sliceLeast,
    gap: space[1],
  },
  stick: {
    width: "100%",
    borderTopLeftRadius: corner.extraSmall,
    borderTopRightRadius: corner.extraSmall,
  },
});
