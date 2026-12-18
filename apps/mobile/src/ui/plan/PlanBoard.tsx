import {
  type Cents,
  capitalize,
  type Group,
  type Line,
  type LineKind,
  lineIcon,
  type MonthKey,
  type PlanBoard,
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
  Easing,
  FadeIn,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { aheadOrigin } from "../ahead/open-month";
import { noteViewSwitch } from "../ahead/view-switch";
import { textStyle } from "../fonts";
import { springLayout } from "../motion";
import { Pocket } from "../objects/Pocket";
import { PocketFigure } from "../objects/PocketFigure";
import { SourceBar } from "../objects/SpendingBar";
import { MoneyInText } from "../pocket/MoneyInText";
import { Button } from "../system/Button";
import { FormSheet } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import {
  type MenuItem,
  type MenuSection,
  OverflowMenu,
} from "../system/OverflowMenu";
import { RingPressable } from "../system/RingPressable";
import { screenTransitions } from "../system/snackbar/transition";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { euros, monthLabel } from "./board-data";
import { bandSpoken, changeSpoken } from "./board-spoken";
import { boardStyle, boardRing as ring } from "./board-style";
import { PLAN_COPY } from "./copy";
import { PlanBar } from "./PlanBar";
import { limitWords, PlanSplit } from "./PlanSplit";

const slide = springLayout(LinearTransition, motion.standard.spatialDefault);
const fade = springLayout(FadeIn, motion.expressive.effectsDefault);
type Save = { id: string } | null;
type Menu = (group: Group, line?: Line) => (MenuSection | MenuItem[])[];

/** The pots at hand, for a savings line's icon (FY-04). */
type Pots = readonly { id: string; icon: string }[];

function openLine(id: string, proposed?: number) {
  router.push({
    pathname: "/plan/line/[id]",
    params: {
      id,
      ...(proposed === undefined ? {} : { proposed: String(proposed) }),
    },
  });
}

// A local return owns both the count and the saved outline. Other store
// changes replace the figure directly and never replay a confirmation.
function Margin({
  amount,
  color,
  saved,
}: {
  amount: number;
  color: string;
  saved: Save;
}) {
  const [shown, setShown] = useState(amount);
  const frame = useRef(amount);
  const last = useRef(saved);
  useEffect(() => {
    const animate = !!saved && saved !== last.current;
    last.current = saved;
    if (!animate || amount === frame.current) {
      frame.current = amount;
      setShown(amount);
      return;
    }
    const start = performance.now(),
      from = frame.current;
    let id: number;
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / motion.budget.plan);
      frame.current = Math.round(from + (amount - from) * (1 - (1 - t) ** 3));
      setShown(frame.current);
      if (t < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [amount, saved]);
  return (
    <View
      accessible
      accessibilityLabel={`${amount < 0 ? PLAN_COPY.short : PLAN_COPY.margin}, ${spokenMoney(Math.abs(amount), { centsMode: "always" })}`}
    >
      <Text style={[textStyle("titleMedium"), { color }]}>
        {amount < 0 ? PLAN_COPY.short : PLAN_COPY.margin}
      </Text>
      <PocketFigure
        cents={Math.abs(shown) as Cents}
        kind="planned"
        color={color}
      />
    </View>
  );
}

function Overview({
  board,
  month,
  current,
  saved,
  jump,
  go,
  cover,
}: {
  board: PlanBoard;
  month: MonthKey;
  current: MonthKey;
  saved: Save;
  jump: (kind: LineKind) => void;
  go: (month: MonthKey) => void;
  cover: () => void;
}) {
  const { pocket } = useTheme();
  const {
    short,
    pocket: { marker, margin, slices },
  } = board;
  const future = month > current;
  const now = short?.month === month;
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
            {now
              ? PLAN_COPY.takeFromAnother
              : PLAN_COPY.missing(euros(-short.margin))}
          </MoneyInText>
        </View>
        <Button
          variant="tonal"
          object
          label={now ? PLAN_COPY.choose : PLAN_COPY.see}
          onPress={now ? cover : () => go(short.month)}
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
      slips={slip}
      pages={[
        {
          name: PLAN_COPY.margin,
          key: "margin",
          content: (
            <View style={boardStyle.inside}>
              <Margin amount={margin} color={color} saved={saved} />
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
  saved: Save;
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
    mark.value = withTiming(0, {
      duration: motion.budget.plan * 2,
      easing: Easing.in(Easing.quad),
    });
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
  saved,
  savedRow,
  future,
  menu,
  reduced,
  pots,
}: {
  cluster: PlanCluster;
  saved: Save;
  savedRow: RefObject<HostInstance | null>;
  future: boolean;
  menu: Menu;
  reduced: boolean;
  pots?: Pots;
}) {
  const { group, total, rows, foldable } = cluster;
  const [expanded, setExpanded] = useState(false);
  return (
    <Animated.View
      layout={reduced ? undefined : slide}
      style={{ gap: space.half }}
    >
      {foldable ? (
        <Bar
          group={group}
          level={cluster.ratio}
          amount={total}
          count={rows.length}
          first
          last={!expanded}
          expanded={expanded}
          saved={saved}
          future={future}
          menu={menu}
          onPress={() => setExpanded(!expanded)}
        />
      ) : null}
      {!foldable || expanded ? (
        <Animated.View
          entering={foldable && !reduced ? fade : undefined}
          style={{
            gap: space.half,
            paddingLeft: foldable ? space[4] + space.half : 0,
          }}
        >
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
              focusTarget={saved?.id === row.line.id ? savedRow : undefined}
              menu={menu}
              pots={pots}
              onPress={() => openLine(row.line.id)}
            />
          ))}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

function Projection({
  board,
  month,
  go,
}: {
  board: PlanBoard;
  month: MonthKey;
  go: (m: MonthKey) => void;
}) {
  const { pocket } = useTheme();
  return (
    <View style={{ marginTop: space[4] + space.half }}>
      <RingPressable
        accessibilityRole="button"
        accessibilityLabel={PLAN_COPY.openAhead}
        ring={ring}
        style={styles.row}
        onPress={() => {
          noteViewSwitch("lines", "ahead");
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
      <Text style={[textStyle("bodyLarge"), { color: pocket.pencil }]}>
        {board.caption}
      </Text>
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
      {board.changes.length ? (
        <Text
          accessibilityRole="header"
          style={[
            textStyle("titleMedium"),
            { marginTop: space[5], color: pocket.ink },
          ]}
        >
          {PLAN_COPY.changes}
        </Text>
      ) : null}
      {board.changes.slice(0, 8).map((change, i) => {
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
            onPress={() => openLine(change.line.id)}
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
                <Text
                  style={[textStyle("bodyMedium"), { color: pocket.pencil }]}
                >
                  {change.hint}
                </Text>
              ) : null}
            </View>
            <MoneyInText style={[boardStyle.money, { color: pocket.pencil }]}>
              {change.amountLabel}
            </MoneyInText>
          </RingPressable>
        );
      })}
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

export function Board({
  board,
  month,
  current,
  groups,
  saved,
  choose,
  scroll,
  add,
  menu,
  pots,
  children,
}: {
  board: PlanBoard;
  month: MonthKey;
  current: MonthKey;
  groups: Group[];
  saved: Save;
  choose: (month: MonthKey) => void;
  scroll: RefObject<ScrollViewInstance | null>;
  add: (kind: LineKind) => void;
  menu: Menu;
  pots?: Pots;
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
  return (
    <>
      {children}
      <Overview
        board={board}
        month={month}
        current={current}
        saved={mark}
        jump={jump}
        go={go}
        cover={() => setCover(true)}
      />
      {board.sections.map((section) =>
        !section.clusters.length && month < current ? null : (
          <Animated.View
            layout={reduced ? undefined : slide}
            key={section.kind}
            onLayout={(e) =>
              targets.current.set(section.kind, {
                ...targets.current.get(section.kind),
                y: e.nativeEvent.layout.y,
              })
            }
            style={{
              paddingTop: space[6] + space.half,
              gap: space["1half"] + size.hairline,
            }}
          >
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
              <Text style={[boardStyle.title, { color: pocket.ink, flex: 1 }]}>
                {section.title}
              </Text>
              {section.clusters.length ? (
                <MoneyInText
                  style={[styles.bandTotal, { color: pocket.pencil }]}
                >
                  {euros(section.total)}
                </MoneyInText>
              ) : null}
            </View>
            {section.clusters.map((cluster) => (
              <Cluster
                key={cluster.group.id}
                cluster={cluster}
                future={month > current}
                menu={menu}
                saved={saved}
                savedRow={savedRow}
                reduced={reduced}
                pots={pots}
              />
            ))}
            {!section.clusters.length ? (
              <RingPressable
                accessibilityRole="button"
                ring={ring}
                style={[styles.addBar, { borderColor: pocket.pencilLine }]}
                onPress={() => add(section.kind)}
              >
                <Icon name="add" size={size.iconDense} color={pocket.action} />
                <Text style={[boardStyle.label, { color: pocket.pencil }]}>
                  {section.emptyLabel}
                </Text>
              </RingPressable>
            ) : null}
          </Animated.View>
        ),
      )}
      {board.sections.some((s) => s.clusters.length) || board.changes.length ? (
        <Projection board={board} month={month} go={go} />
      ) : null}
      {cover && need > 0 ? (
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
            {board.cover.length ? PLAN_COPY.whichLine : PLAN_COPY.noLineEnough}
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
                  openLine(
                    row.line.id,
                    Math.max(0, row.amount - row.carried - need),
                  );
                }}
              />
            ) : null;
          })}
        </FormSheet>
      ) : null}
    </>
  );
}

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
