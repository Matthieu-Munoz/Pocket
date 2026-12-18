import {
  type Cents,
  capitalize,
  type Group,
  type Line,
  type LineKind,
  type MonthKey,
  type PlanBoard,
  type PlanCluster,
  type PlanSlice,
  spokenMoney,
} from "@pocket/shared";
import { corner, motion } from "@pocket/tokens";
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
  useWindowDimensions,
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
import { noteViewSwitch } from "../ahead/view-switch";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { springLayout } from "../motion";
import { Pocket } from "../objects/Pocket";
import { SlantedLevel } from "../objects/SlantedLevel";
import { SourceBar } from "../objects/SpendingBar";
import { MoneyInText } from "../pocket/MoneyInText";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { FormSheet } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { Icon, type SymbolName } from "../system/Icon";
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
import { Chevron } from "./Chevron";

const ring = { radius: corner.small, inside: true };
const slide = springLayout(LinearTransition, motion.standard.spatialDefault);
const fade = springLayout(FadeIn, motion.expressive.effectsDefault);
const timing = {
  duration: motion.budget.plan,
  easing: Easing.bezier(0.2, 0, 0, 1),
};
type Save = { id: string } | null;
type Menu = (group: Group, line?: Line) => (MenuSection | MenuItem[])[];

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
  const [whole, cents] = euros(Math.abs(shown), true).split(",");
  return (
    <View
      accessible
      accessibilityLabel={`${amount < 0 ? "Il manque" : "Marge prévue"}, ${spokenMoney(Math.abs(amount), { centsMode: "always" })}`}
    >
      <Text style={[textStyle("titleMedium"), { color }]}>
        {amount < 0 ? "Il manque" : "Marge prévue"}
      </Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.amount, { color }]}
      >
        {widenSeparators(whole ?? "", styles.amount)}
        <Text style={{ fontSize: 28 }}>,{cents}</Text>
      </Text>
    </View>
  );
}

function Slice({
  slice,
  future,
  jump,
  animate,
}: {
  slice: PlanSlice;
  future: boolean;
  jump: (kind: LineKind) => void;
  animate: boolean;
}) {
  const { pocket, dark } = useTheme();
  const { kind, label, spoken, ratio } = slice;
  const fraction = useSharedValue(ratio);
  useEffect(() => {
    fraction.value = animate ? withTiming(ratio, timing) : ratio;
  }, [animate, fraction, ratio]);
  const style = useAnimatedStyle(() => ({ flexGrow: fraction.value }));
  const tone = kind === "bill" ? 0.88 : kind === "spending" ? 0.58 : 0.32;
  const color =
    kind === "margin"
      ? pocket.highlight
      : future
        ? withOpacity(dark ? pocket.brandPencil : pocket.pencil, tone * 0.72)
        : withOpacity(pocket.onBrand, tone);
  const content = (
    <>
      <View style={styles.slice}>
        <SlantedLevel level={1} cut={kind !== "margin"} color={color} />
      </View>
      <Text
        numberOfLines={2}
        style={[
          styles.caption,
          {
            marginTop: 6,
            color: future ? pocket.pencil : pocket.brandPencil,
            textAlign: kind === "margin" ? "right" : "left",
          },
        ]}
      >
        {ratio < 0.13 ? "" : label}
      </Text>
    </>
  );
  return (
    <Animated.View style={[style, { flexBasis: 0, minWidth: 3 }]}>
      {kind === "margin" ? (
        <View accessibilityLabel={spoken}>{content}</View>
      ) : (
        <RingPressable
          accessibilityRole="button"
          accessibilityLabel={spoken}
          ring={{ ...ring, color: future ? pocket.action : pocket.onBrand }}
          onPress={() => jump(kind)}
        >
          {content}
        </RingPressable>
      )}
    </Animated.View>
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
      <View style={[styles.slip, { backgroundColor: pocket.slip }]}>
        <View style={{ flex: 1 }}>
          <Text style={[textStyle("titleMedium"), { color: pocket.ink }]}>
            {now
              ? "Le plan est trop juste"
              : `${capitalize(monthLabel(short.month))} est trop juste`}
          </Text>
          <MoneyInText
            style={[textStyle("bodyMedium"), { color: pocket.pencil }]}
          >
            {now
              ? "Prends sur une autre ligne"
              : `Il manque ${euros(-short.margin)}`}
          </MoneyInText>
        </View>
        <Button
          variant="tonal"
          object
          label={now ? "Choisir" : "Voir"}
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
          name: "Marge prévue",
          key: "margin",
          content: (
            <View style={styles.inside}>
              <Margin amount={margin} color={color} saved={saved} />
              {board.pocket.opening !== 0 ? (
                <Text style={[textStyle("bodyMedium"), { color }]}>
                  Sur tes comptes au départ ·{" "}
                  <MoneyInText widenWith={textStyle("bodyMedium")}>
                    {euros(board.pocket.opening, true)}
                  </MoneyInText>
                </Text>
              ) : null}
              {slices.length ? (
                <View style={{ marginTop: marker === null ? 16 : 38 }}>
                  <View style={{ flexDirection: "row", gap: 3 }}>
                    {slices.map((slice) => (
                      <Slice
                        slice={slice}
                        future={future}
                        key={slice.kind}
                        jump={jump}
                        animate={!!saved}
                      />
                    ))}
                  </View>
                  {marker !== null ? (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.marker,
                        {
                          left: `${marker * 100}%`,
                          backgroundColor: pocket.highlight,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.caption,
                          styles.flag,
                          {
                            backgroundColor: pocket.highlight,
                            color: pocket.onHighlight,
                          },
                          marker < 0.45 ? { left: 0 } : { right: 0 },
                        ]}
                      >
                        {board.pocket.opening ? "ton budget" : "tes revenus"}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : (
                <Text style={[textStyle("bodyLarge"), { marginTop: 8, color }]}>
                  Commence par ce que tu gagnes.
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
  onPress: () => void;
}) {
  const { pocket, group: look, highContrast } = useTheme();
  const large = stacksAt(useWindowDimensions().fontScale);
  const [open, setOpen] = useState(false);
  const tone = look(group.color);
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
  const hint = row?.hint ?? (count ? `${count} lignes` : null);
  return (
    <View>
      <RingPressable
        ref={focusTarget}
        ring={ring}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={
          row?.spoken ??
          `${name}, ${hint}, ${spokenMoney(amount as Cents, { planned: true })}`
        }
        onPress={onPress}
        onLongPress={
          group.archivedAt === null ? () => setOpen(true) : undefined
        }
        android_ripple={{
          color: withOpacity(pocket.ink, motion.stateLayer.pressed),
          foreground: true,
        }}
        style={[
          styles.bar,
          {
            borderTopLeftRadius: first ? 8 : 2,
            borderTopRightRadius: first ? 8 : 2,
            borderBottomLeftRadius: last ? 8 : 2,
            borderBottomRightRadius: last ? 8 : 2,
            backgroundColor: row?.outline ? undefined : tone.track,
            borderWidth: row?.outline || highContrast ? 1.5 : 0,
            borderColor: highContrast ? pocket.ink : pocket.divider,
          },
        ]}
      >
        {row?.outline ? null : (
          <SlantedLevel
            level={level}
            color={withOpacity(tone.fill, 0.82)}
            faded={future}
            plan
          />
        )}
        <Icon name={group.icon as SymbolName} size={21} color={pocket.ink} />
        <View style={[styles.name, large && styles.stacked]}>
          <Text style={[styles.label, { color: pocket.ink }]}>
            {name}
            {hint ? (
              <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
                {`  ${hint}`}
              </Text>
            ) : null}
          </Text>
          <MoneyInText style={[styles.money, { color: pocket.ink }]}>
            {euros(amount)}
          </MoneyInText>
        </View>
        {expanded === undefined ? null : <Chevron expanded={expanded} />}
        {selected ? (
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              outline,
              { borderWidth: 3, borderRadius: 8, borderColor: pocket.action },
            ]}
          />
        ) : null}
      </RingPressable>
      {open ? (
        <OverflowMenu
          open
          onClose={() => setOpen(false)}
          anchor={{ right: 0, top: 48, width: 48 }}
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
}: {
  cluster: PlanCluster;
  saved: Save;
  savedRow: RefObject<HostInstance | null>;
  future: boolean;
  menu: Menu;
  reduced: boolean;
}) {
  const { group, total, rows, foldable } = cluster;
  const [expanded, setExpanded] = useState(false);
  return (
    <Animated.View layout={reduced ? undefined : slide} style={{ gap: 2 }}>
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
          style={{ gap: 2, paddingLeft: foldable ? 18 : 0 }}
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
    <View style={{ marginTop: 18 }}>
      <RingPressable
        accessibilityRole="button"
        accessibilityLabel="Mois après mois. Ouvrir À venir"
        ring={ring}
        style={styles.row}
        onPress={() => {
          noteViewSwitch("lines", "ahead");
          router.setParams({ view: "ahead" });
        }}
      >
        <Text style={[styles.heading, { color: pocket.ink }]}>
          Mois après mois
        </Text>
        <Icon name="chevron_right" size={18} color={pocket.pencil} />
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
                      height: 72,
                      borderWidth: 1.5,
                      borderStyle: "dashed",
                      borderColor: pocket.pencilLine,
                    }
                  : {
                      height: Math.max(3, 72 * p.ratio),
                      backgroundColor:
                        p.month === month
                          ? pocket.action
                          : withOpacity(pocket.action, 0.26),
                    },
              ]}
            />
            <Text
              style={[
                styles.caption,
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
            { marginTop: 20, color: pocket.ink },
          ]}
        >
          Ce qui change
        </Text>
      ) : null}
      {board.changes.slice(0, 8).map((change, i) => {
        const again = board.changes[i - 1]?.month === change.month;
        return (
          <RingPressable
            key={change.line.id + change.month + change.hint}
            ring={ring}
            accessibilityRole="button"
            accessibilityLabel={[
              monthLabel(change.month),
              change.line.name,
              change.hint,
              change.amountLabel,
            ]
              .filter(Boolean)
              .join(", ")}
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
                { width: 60, color: pocket.pencil },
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
            <Text style={[styles.money, { color: pocket.pencil }]}>
              {change.amountLabel}
            </Text>
          </RingPressable>
        );
      })}
      <View
        style={{
          marginTop: 14,
          paddingTop: 6,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: pocket.divider,
        }}
      >
        {(
          [
            ["autorenew", "Abonnements", "/subscriptions"],
            ["inventory_2", "Lignes archivées", "/plan/archived"],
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
                : router.push(path)
            }
          >
            <Icon name={icon} size={20} color={pocket.pencil} />
            <Text
              style={[textStyle("bodyLarge"), { color: pocket.ink, flex: 1 }]}
            >
              {label}
            </Text>
            <Icon name="chevron_right" size={18} color={pocket.pencil} />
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
            style={{ paddingTop: 26, gap: 7 }}
          >
            <View
              accessible
              accessibilityRole="header"
              ref={(node) => {
                targets.current.set(section.kind, {
                  y: targets.current.get(section.kind)?.y ?? 0,
                  node,
                });
              }}
              style={[styles.row, { minHeight: 27, marginBottom: 3 }]}
            >
              <Text style={[styles.heading, { color: pocket.ink, flex: 1 }]}>
                {section.title}
              </Text>
              {section.clusters.length ? (
                <MoneyInText
                  style={[styles.money, { color: pocket.pencil, fontSize: 18 }]}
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
              />
            ))}
            {!section.clusters.length ? (
              <RingPressable
                accessibilityRole="button"
                ring={ring}
                style={[
                  styles.bar,
                  {
                    borderRadius: 8,
                    borderStyle: "dashed",
                    borderWidth: 1.5,
                    borderColor: pocket.pencilLine,
                  },
                ]}
                onPress={() => add(section.kind)}
              >
                <Icon name="add" size={20} color={pocket.action} />
                <Text style={[styles.label, { color: pocket.pencil }]}>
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
          title={`Trouver ${euros(need)}`}
          cross
          dirty={false}
          onClose={() => setCover(false)}
          action={() => null}
        >
          <Text
            style={[
              textStyle("bodyLarge"),
              { color: pocket.pencil, marginBottom: 12 },
            ]}
          >
            {board.cover.length
              ? "Sur quelle ligne les prendre, chaque mois ?"
              : "Aucune ligne ne suffit. Ajuste ton plan ligne par ligne."}
          </Text>
          {board.cover.map((row) => {
            const group = groups.find((g) => g.id === row.line.groupId);
            return group ? (
              <SourceBar
                key={row.line.id}
                name={row.line.name}
                icon={group.icon}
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

const styles = StyleSheet.create({
  amount: {
    fontFamily: "PocketNum-PencilSemiBold",
    fontSize: 52,
    lineHeight: 64,
    letterSpacing: -1,
  },
  inside: { paddingHorizontal: 20, paddingTop: 12 },
  slip: {
    marginHorizontal: 8,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 24,
    marginBottom: -16,
  },
  marker: { position: "absolute", top: -8, width: 2, height: 60 },
  flag: {
    position: "absolute",
    top: -16,
    width: 92,
    textAlign: "center",
    borderRadius: 4,
  },
  slice: { height: 44, overflow: "hidden", borderRadius: 5 },
  caption: { ...textStyle("bodySmall"), fontSize: 13, lineHeight: 17 },
  heading: { ...textStyle("titleMedium"), fontSize: 18, lineHeight: 24 },
  money: { ...amountTextStyle("pot", "planned"), fontSize: 16, lineHeight: 22 },
  label: { ...textStyle("titleMedium"), fontSize: 16, flexShrink: 1 },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 },
  bar: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    overflow: "hidden",
  },
  name: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
  months: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginTop: 12,
    marginHorizontal: -3,
  },
  column: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    minHeight: 94,
    paddingHorizontal: 3,
    gap: 4,
  },
  stick: { width: "100%", borderTopLeftRadius: 4, borderTopRightRadius: 4 },
});
