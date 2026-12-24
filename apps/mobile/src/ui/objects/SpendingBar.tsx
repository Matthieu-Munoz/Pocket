// A budget line as a level (pocket-objects § Spending bar): the colour left
// is the money left. The closed bar has no amount; opened in place under
// itself (`home.lines.open`), it says how much, shows the last six months and
// what can be done. One line open at a time.
import type {
  BarAction,
  BarHistory,
  BarText,
  BarView,
  GroupColor,
  Id,
  UnplannedBarView,
} from "@pocket/shared";
import { NBSP } from "@pocket/shared";
import { corner, lock, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  type HostInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { springFor } from "../motion";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { CrossFade } from "../system/CrossFade";
import { Fade } from "../system/Fade";
import { Icon, type SymbolName } from "../system/Icon";
import {
  RingPressable,
  type RingPressableProps,
} from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { StateLayer } from "../system/StateLayer";
import {
  type Closing,
  type Measurable,
  useRevealAboveDock,
} from "../system/screen-scroll";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { FadedHatch } from "./FadedHatch";
import {
  objectPencilStyle,
  objectSize,
  objectTextStyle,
  textCut,
} from "./object-type";
import { SlantedLevel } from "./SlantedLevel";
import { Unfold } from "./Unfold";

/** Half the room between two bars: each one's target takes it. */
const HALF_GAP = size.spendingBarGap / 2;
const ICON = lock.size.objectIcon;
/** The history's highest column. */
const COLUMN = lock.size.spendingColumn;
/** Six captions side by side: larger, _sept._ breaks. The image is spoken whole. */
const CAPTION_CAP = lock.ratio.captionCap;
/** The bar's foot squares as its panel opens (`Unfold`'s spring). */
const JOIN = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};

export type SpendingBarsProps = {
  bars: readonly BarView[];
  unplanned?: UnplannedBarView | null;
  onAction: (bar: BarView, action: BarAction) => void;
  /** _Hors plan_'s own action; without it, none is drawn there. */
  onUnplanned?: (action: BarAction) => void;
  /** Opens one of its expenses, by the operation's id. */
  onUnplannedRow?: (id: Id) => void;
  /**
   * Home's (`home.lines.reveal-above-the-dock`, D14.4): a line opened near
   * the bottom scrolls the screen until its panel clears the dock. Comptes'
   * loans, À venir and the sheets keep their scroll.
   */
  reveal?: boolean;
};

const UNPLANNED = "unplanned";

/** What a bar tells once per opening: its node, its height, its panel's. */
type Opened = (node: Measurable | null, bar: number, panel: number) => void;

/** The month's lines, in the plan's order, then _Hors plan_. */
export function SpendingBars({
  bars,
  unplanned,
  onAction,
  onUnplanned,
  onUnplannedRow,
  reveal = false,
}: SpendingBarsProps) {
  const [open, setOpen] = useState<string | null>(null);
  const revealAboveDock = useRevealAboveDock();
  // Each line's node and bar height as it last opened, and the line closing
  // as another opens: when it is above, it is handed over and the screen
  // measures what its panel still shows (D14.4's interruption: the settled
  // layout counts, not the collapsing one, nor the height it opened to).
  const lines = useRef(new Map<string, Closing>());
  const leaving = useRef<string | null>(null);
  const order = [...bars.map((b) => b.id as string), UNPLANNED];
  const toggle = (id: string) => {
    leaving.current = open !== null && open !== id ? open : null;
    setOpen(open === id ? null : id);
  };
  const opened =
    (id: string): Opened =>
    (node, bar, panel) => {
      const was = leaving.current;
      const above =
        was !== null && order.indexOf(was) < order.indexOf(id)
          ? (lines.current.get(was) ?? null)
          : null;
      lines.current.set(id, { node, bar });
      if (reveal) revealAboveDock(node, bar + panel, above);
    };
  return (
    <View style={styles.list}>
      <RowMotion scope="">
        {bars.map((bar) => (
          <SpendingBar
            key={bar.id}
            view={bar}
            open={open === bar.id}
            onToggle={() => toggle(bar.id)}
            onOpened={opened(bar.id)}
            onAction={(action) => onAction(bar, action)}
          />
        ))}
        {unplanned?.visible ? (
          <UnplannedBar
            key={UNPLANNED}
            view={unplanned}
            open={open === UNPLANNED}
            onToggle={() => toggle(UNPLANNED)}
            onOpened={opened(UNPLANNED)}
            onAction={onUnplanned}
            onRow={onUnplannedRow}
          />
        ) : null}
      </RowMotion>
    </View>
  );
}

type Hold = Pick<
  RingPressableProps,
  "onLongPress" | "accessibilityActions" | "onAccessibilityAction"
>;

export type SpendingBarProps = {
  view: BarView;
  open: boolean;
  onToggle: () => void;
  onAction: (action: BarAction) => void;
  /** Once per opening by a tap (`SpendingBars`' reveal). */
  onOpened?: Opened;
  /** A hold on the bar, and the same in TalkBack's menu (`useHoldMenu`). */
  hold?: Hold;
  /** Another content under the bar than the line's own panel. */
  children?: ReactNode;
};

export function SpendingBar({
  view,
  open,
  onToggle,
  onAction,
  onOpened,
  hold,
  children,
}: SpendingBarProps) {
  const theme = useTheme();
  const group = theme.group(view.color);
  const { sentence, second, history, actions } = view.panel;
  return (
    <Bar
      name={view.name}
      icon={view.icon}
      end={view.end}
      spoken={view.spoken}
      pencil={view.planned}
      outline={view.outline || (theme.highContrast && view.level !== null)}
      track={view.level === null ? undefined : group.track}
      open={open}
      onToggle={onToggle}
      onOpened={onOpened}
      hold={hold}
      fill={
        <>
          {/* Overspent, the level goes down to nothing under the hatch. */}
          {view.over || view.level !== null ? (
            <SlantedLevel
              level={view.over ? 0 : (view.level ?? 0)}
              color={group.fill}
              faded={view.planned}
            />
          ) : null}
          <Fade slow shown={view.over} style={StyleSheet.absoluteFill}>
            <FadedHatch ground={theme.colors.surface} />
          </Fade>
        </>
      }
    >
      {children ?? (
        <>
          <Sentence parts={sentence} />
          {second ? <Sentence parts={second} second /> : null}
          {history ? <History history={history} color={group.fill} /> : null}
          {actions.length > 0 ? (
            <Actions of={view.name} actions={actions} onAction={onAction} />
          ) : null}
        </>
      )}
    </Bar>
  );
}

/** What can be done from an open bar: the first thing to do is filled. */
function Actions({
  of,
  actions,
  onAction,
}: {
  /** The bar's name: said, not drawn. */
  of: string;
  actions: readonly BarAction[];
  onAction: (action: BarAction) => void;
}) {
  const covers = actions.some((a) => a.kind === "cover");
  return (
    <View style={styles.actions}>
      {actions.map((action) => (
        <Button
          key={action.kind}
          object
          variant={
            action.kind === "cover" || (action.kind === "add" && !covers)
              ? "tonal"
              : "text"
          }
          label={action.label}
          accessibilityLabel={`${action.label}, ${of}`}
          onPress={() => onAction(action)}
        />
      ))}
    </View>
  );
}

export type SourceBarProps = {
  name: string;
  icon: string;
  color: GroupColor;
  /** What is left of the line, 0 to 1. */
  level: number;
  /** At the end: here the amount is the choice. */
  amount: string;
  spoken: string;
  disabled?: boolean;
  onPress: () => void;
};

/** A line to take money from: the bar, pressed once (Move money sheet). */
export function SourceBar({
  name,
  icon,
  color,
  level,
  amount,
  spoken,
  disabled,
  onPress,
}: SourceBarProps) {
  const theme = useTheme();
  const group = theme.group(color);
  return (
    <Bar
      name={name}
      icon={icon}
      end={amount}
      money
      spoken={spoken}
      outline={theme.highContrast}
      track={group.track}
      disabled={disabled}
      onToggle={onPress}
      fill={<SlantedLevel level={level} color={group.fill} />}
    />
  );
}

function UnplannedBar({
  view,
  open,
  onToggle,
  onOpened,
  onAction,
  onRow,
}: {
  view: UnplannedBarView;
  open: boolean;
  onToggle: () => void;
  onOpened?: Opened;
  onAction?: (action: BarAction) => void;
  onRow?: (id: Id) => void;
}) {
  const { colors } = useTheme();
  const amount = amountTextStyle("body", "real");
  return (
    <Bar
      name={view.name}
      icon="more_horiz"
      end={view.end}
      spoken={view.spoken}
      open={open}
      onToggle={onToggle}
      onOpened={onOpened}
    >
      <Sentence parts={view.sentence} />
      <View style={styles.rows}>
        {view.rows.map((row) => {
          const words = (
            <>
              <Text
                style={[
                  textStyle("bodyLarge"),
                  styles.rowName,
                  { color: colors.onSurface },
                ]}
              >
                {row.name}
              </Text>
              <CrossFade value={row.amount} align="end">
                <Text style={[amount, { color: colors.onSurface }]}>
                  {widenSeparators(row.amount, amount)}
                </Text>
              </CrossFade>
            </>
          );
          return onRow ? (
            <RingPressable
              key={row.id}
              ring={{ radius: corner.small, inside: true }}
              accessibilityRole="button"
              accessibilityLabel={`${row.name}, ${row.amount}`}
              hitSlop={{ top: ROW_SLOP, bottom: ROW_SLOP }}
              onPress={() => onRow(row.id)}
              style={styles.row}
            >
              {words}
            </RingPressable>
          ) : (
            <View key={row.id} style={styles.row}>
              {words}
            </View>
          );
        })}
      </View>
      {onAction && view.actions?.length ? (
        <Actions of={view.name} actions={view.actions} onAction={onAction} />
      ) : null}
    </Bar>
  );
}

/** An expense's touch target, half of what its row misses on each side. */
const ROW_SLOP = Math.max(0, size.touchTarget - lock.size.spendingRow) / 2;

/** An amount at a bar's end, where it is the choice. */
const SOURCE = { ...amountTextStyle("pot", "real") };

/** One line: the bar, never moving, and what is open under it. */
function Bar({
  name,
  icon,
  end,
  spoken,
  open,
  onToggle,
  onOpened,
  hold,
  disabled,
  money = false,
  track,
  fill,
  outline = false,
  pencil = false,
  children,
}: {
  name: string;
  icon: string;
  end: string | null;
  spoken: string;
  /** Absent: the bar is only pressed, nothing opens under it. */
  open?: boolean;
  onToggle: () => void;
  onOpened?: Opened;
  hold?: Hold;
  disabled?: boolean;
  /** `end` is an amount. */
  money?: boolean;
  track?: string;
  fill?: ReactNode;
  outline?: boolean;
  pencil?: boolean;
  children?: ReactNode;
}) {
  const { colors, pocket, dark, highContrast } = useTheme();
  const large = stacksAt(useWindowDimensions().fontScale);
  const [pressed, setPressed] = useState(false);
  // Measured for the reveal above the dock (D14.4): the line's place and
  // the bar's own height, the panel's comes with its opening.
  const line = useRef<HostInstance>(null);
  const barHeight = useRef(0);
  const reduced = useReducedMotion();
  const join = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    const to = open ? 1 : 0;
    join.value = reduced ? to : withSpring(to, JOIN);
  }, [open, reduced, join]);
  const foot = useAnimatedStyle(() => ({
    borderBottomLeftRadius: corner.small * (1 - join.value),
    borderBottomRightRadius: corner.small * (1 - join.value),
  }));
  return (
    <View ref={line}>
      <RingPressable
        onLayout={(e) => {
          barHeight.current = e.nativeEvent.layout.height;
        }}
        ring={{ radius: corner.small, inside: true }}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityState={open === undefined ? undefined : { expanded: open }}
        disabled={disabled}
        layer={false}
        {...hold}
        onPress={onToggle}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={styles.target}
      >
        {/* Open, the bar meets its panel square, as web (FV-09). */}
        <Animated.View style={[styles.bar, { backgroundColor: track }, foot]}>
          {fill}
          {outline ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.outline,
                {
                  borderColor: highContrast
                    ? colors.onSurface
                    : withOpacity(colors.onSurface, dark ? 0.4 : 0.33),
                },
                foot,
              ]}
            />
          ) : null}
          <StateLayer color={colors.onSurface} pressed={pressed && !disabled} />
          <Icon
            name={icon as SymbolName}
            size={ICON}
            color={colors.onSurface}
          />
          <View style={large ? styles.lines : styles.line}>
            <Text
              style={[
                pencil ? objectPencilStyle("name") : objectTextStyle("name"),
                styles.name,
                !pencil && styles.strong,
                large && styles.nameAbove,
                { color: colors.onSurface },
              ]}
            >
              {name}
            </Text>
            {end ? (
              <CrossFade
                quiet={!money}
                value={end}
                align={large ? "start" : "end"}
                style={large ? null : money ? styles.kept : styles.gives}
              >
                <Text
                  style={[
                    money ? SOURCE : textStyle("bodyLarge"),
                    large ? styles.endUnder : styles.end,
                    money && styles.money,
                    { color: money ? colors.onSurface : pocket.pencil },
                  ]}
                >
                  {money ? widenSeparators(end, SOURCE) : end}
                </Text>
              </CrossFade>
            ) : null}
          </View>
        </Animated.View>
      </RingPressable>
      {open === undefined ? null : (
        <View style={styles.under}>
          <Unfold
            open={open}
            onOpened={
              onOpened
                ? (panel) => onOpened(line.current, barHeight.current, panel)
                : undefined
            }
          >
            <View style={[styles.panel, { backgroundColor: pocket.slip }]}>
              {children}
            </View>
          </Unfold>
        </View>
      )}
    </View>
  );
}

/** _Il reste **13 €** jusqu’à dimanche_: the amount big, the plan in pencil. */
function Sentence({
  parts,
  second = false,
}: {
  parts: BarText;
  second?: boolean;
}) {
  const { colors, pocket } = useTheme();
  const words = second
    ? textStyle("bodyMedium")
    : objectTextStyle("labelLoose");
  return (
    <CrossFade quiet value={parts.map((part) => part.text).join("")}>
      <Text
        style={[
          words,
          second ? styles.second : styles.first,
          { color: pocket.pencil },
        ]}
      >
        {parts.map((part, i) => {
          const key = `${i}-${part.text}`;
          const next = parts[i + 1];
          if (part.look === "text")
            return (
              <Text key={key}>
                {widenSeparators(part.text, words)}
                {!second && next?.look === "amount" ? <Gap /> : null}
              </Text>
            );
          // The amount the sentence is about, planned in a month to come.
          const big = !second && (part.look === "amount" || i === 0);
          const kind = part.look === "planned" ? "planned" : "real";
          const style = big
            ? amountTextStyle("opened", kind)
            : {
                ...amountTextStyle("body", kind),
                fontSize: second ? 14 : 15,
                lineHeight: second ? 20 : 22,
              };
          return (
            <Text
              key={key}
              style={[
                style,
                {
                  color: kind === "planned" ? pocket.pencil : colors.onSurface,
                },
              ]}
            >
              {widenSeparators(part.text, style)}
              {big && next ? <Gap /> : null}
            </Text>
          );
        })}
      </Text>
    </CrossFade>
  );
}

/**
 * A little room beside the big amount: a small space of its own, since Android
 * drops a lone character's letter spacing.
 */
const Gap = () => <Text style={styles.gap}>{NBSP}</Text>;

/** Six months of what was spent, as one image. */
function History({ history, color }: { history: BarHistory; color: string }) {
  const { colors, pocket } = useTheme();
  return (
    <>
      <View
        accessible
        role="img"
        accessibilityLabel={history.spoken}
        style={styles.history}
      >
        {history.columns.map((column) => {
          const ink = column.current ? colors.onSurface : pocket.pencil;
          return (
            <View key={column.label} style={styles.column}>
              <Text
                maxFontSizeMultiplier={CAPTION_CAP}
                style={[
                  CAPTION_AMOUNT,
                  !column.current && styles.past,
                  { color: pocket.pencil },
                ]}
              >
                {widenSeparators(column.amount, CAPTION_AMOUNT)}
              </Text>
              <View
                style={[
                  styles.stick,
                  {
                    height: Math.max(
                      column.level > 0 ? 12 : 2,
                      column.level * COLUMN,
                    ),
                    backgroundColor: color,
                  },
                  column.current && {
                    borderWidth: size.fieldBorder,
                    borderColor: colors.onSurface,
                  },
                ]}
              />
              <Text
                maxFontSizeMultiplier={CAPTION_CAP}
                style={[
                  textStyle("bodyMedium"),
                  styles.figure,
                  column.current && styles.strong,
                  { color: ink },
                ]}
              >
                {column.label}
              </Text>
            </View>
          );
        })}
      </View>
      {history.usual ? (
        <Text
          style={[
            textStyle("bodyMedium"),
            styles.usual,
            { color: pocket.pencil },
          ]}
        >
          {widenSeparators(history.usual, textStyle("bodyMedium"))}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  list: { marginVertical: -HALF_GAP },
  target: { paddingVertical: HALF_GAP },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: lock.space.rowGap,
    minHeight: size.spendingBar,
    paddingVertical: space["1half"],
    paddingLeft: space[3],
    paddingRight: lock.space.card,
    borderRadius: corner.small,
    overflow: "hidden",
  },
  outline: {
    ...StyleSheet.absoluteFill,
    borderWidth: size.fieldBorder,
    borderRadius: corner.small,
  },
  name: { flexGrow: 1, flexShrink: 1 },
  // The lock's bar is 550: its name between the roles' weights.
  strong: { fontFamily: textCut(550) },
  // An amount is the choice: the name gives way, the € stays on its line.
  money: {
    fontSize: SOURCE.fontSize,
    lineHeight: SOURCE.lineHeight,
  },
  kept: { flexShrink: 0 },
  gives: { flexShrink: 1 },
  line: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: lock.space.rowGap,
  },
  // From 130 % text the state goes under the name, so neither breaks a word.
  lines: { flex: 1 },
  // As tall as its text: grown, it sat higher than its icon.
  nameAbove: { flexGrow: 0 },
  end: { ...objectSize("label"), textAlign: "right" },
  endUnder: objectSize("label"),
  under: { marginTop: -HALF_GAP, marginBottom: HALF_GAP },
  panel: {
    paddingTop: lock.space.card,
    paddingRight: lock.space.card,
    paddingBottom: space[4],
    paddingLeft: space[3],
    borderBottomLeftRadius: corner.medium,
    borderBottomRightRadius: corner.medium,
  },
  gap: { fontSize: space[3] },
  // The amount's line is 30 high, and Android gives it the words' 22.
  first: { paddingVertical: space[1] },
  second: { marginTop: space.half },
  history: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: lock.space.gap,
    minHeight: lock.size.spendingPanel,
    marginTop: space[3],
  },
  column: { flex: 1, gap: lock.space.tight },
  stick: {
    borderTopLeftRadius: space[1],
    borderTopRightRadius: space[1],
  },
  figure: { ...objectSize("caption"), textAlign: "center" },
  past: { fontFamily: textCut(400) },
  usual: { marginTop: space[2] },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space[2],
    marginTop: space[2],
  },
  rows: { marginTop: space["1half"] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[3],
    minHeight: lock.size.spendingRow,
  },
  rowName: { flexShrink: 1 },
});

/** A history column's amount: `amount.small` at the caption's size. */
const CAPTION_AMOUNT = [amountTextStyle("small", "real"), styles.figure];
