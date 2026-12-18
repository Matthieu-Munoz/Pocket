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
  UnplannedBarView,
} from "@pocket/shared";
import { NBSP } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useRef, useState } from "react";
import {
  type HostInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useRevealAboveDock } from "../system/screen-scroll";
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
const ICON = 22;
/** The history's highest column. */
const COLUMN = 54;
/** Six captions side by side: larger, _sept._ breaks. The image is spoken whole. */
const CAPTION_CAP = 1.4;

export type SpendingBarsProps = {
  bars: readonly BarView[];
  unplanned?: UnplannedBarView | null;
  onAction: (bar: BarView, action: BarAction) => void;
};

const UNPLANNED = "unplanned";

/** The month's lines, in the plan's order, then _Hors plan_. */
export function SpendingBars({ bars, unplanned, onAction }: SpendingBarsProps) {
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (id: string) => setOpen((was) => (was === id ? null : id));
  return (
    <View style={styles.list}>
      {bars.map((bar) => (
        <SpendingBar
          key={bar.id}
          view={bar}
          open={open === bar.id}
          onToggle={() => toggle(bar.id)}
          onAction={(action) => onAction(bar, action)}
        />
      ))}
      {unplanned?.visible ? (
        <UnplannedBar
          view={unplanned}
          open={open === UNPLANNED}
          onToggle={() => toggle(UNPLANNED)}
        />
      ) : null}
    </View>
  );
}

export type SpendingBarProps = {
  view: BarView;
  open: boolean;
  onToggle: () => void;
  onAction: (action: BarAction) => void;
  /** Another content under the bar than the line's own panel. */
  children?: ReactNode;
};

export function SpendingBar({
  view,
  open,
  onToggle,
  onAction,
  children,
}: SpendingBarProps) {
  const theme = useTheme();
  const group = theme.group(view.color);
  const { sentence, second, history, actions } = view.panel;
  const covers = actions.some((a) => a.kind === "cover");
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
      fill={
        view.over ? (
          <FadedHatch ground={theme.colors.surface} />
        ) : view.level !== null ? (
          <SlantedLevel
            level={view.level}
            color={group.fill}
            faded={view.planned}
          />
        ) : null
      }
    >
      {children ?? (
        <>
          <Sentence parts={sentence} />
          {second ? <Sentence parts={second} second /> : null}
          {history ? <History history={history} color={group.fill} /> : null}
          {actions.length > 0 ? (
            <View style={styles.actions}>
              {actions.map((action) => (
                <Button
                  key={action.kind}
                  object
                  variant={
                    action.kind === "cover" ||
                    (action.kind === "add" && !covers)
                      ? "tonal"
                      : "text"
                  }
                  label={action.label}
                  accessibilityLabel={`${action.label}, ${view.name}`}
                  onPress={() => onAction(action)}
                />
              ))}
            </View>
          ) : null}
        </>
      )}
    </Bar>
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
}: {
  view: UnplannedBarView;
  open: boolean;
  onToggle: () => void;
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
    >
      <Sentence parts={view.sentence} />
      <View style={styles.rows}>
        {view.rows.map((row) => (
          <View key={row.id} style={styles.row}>
            <Text
              style={[
                textStyle("bodyLarge"),
                styles.rowName,
                { color: colors.onSurface },
              ]}
            >
              {row.name}
            </Text>
            <Text style={[amount, { color: colors.onSurface }]}>
              {widenSeparators(row.amount, amount)}
            </Text>
          </View>
        ))}
      </View>
    </Bar>
  );
}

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
  // Opened near the bottom, its actions came under the dock: the screen
  // brings the bar and its panel into the room the dock leaves.
  const reveal = useRevealAboveDock();
  const line = useRef<HostInstance>(null);
  const barHeight = useRef(0);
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
        onPress={onToggle}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={styles.target}
      >
        {open ? (
          <View style={[styles.behind, { backgroundColor: pocket.slip }]} />
        ) : null}
        <View style={[styles.bar, { backgroundColor: track }]}>
          {fill}
          {outline ? (
            <View
              pointerEvents="none"
              style={[
                styles.outline,
                {
                  borderColor: highContrast
                    ? colors.onSurface
                    : withOpacity(colors.onSurface, dark ? 0.4 : 0.33),
                },
              ]}
            />
          ) : null}
          {pressed ? (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: withOpacity(
                    colors.onSurface,
                    motion.stateLayer.pressed,
                  ),
                },
              ]}
            />
          ) : null}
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
            ) : null}
          </View>
        </View>
      </RingPressable>
      {open === undefined ? null : (
        <View style={styles.under}>
          <Unfold
            open={open}
            onOpened={(height) =>
              reveal(line.current, barHeight.current + height)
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
              { color: kind === "planned" ? pocket.pencil : colors.onSurface },
            ]}
          >
            {widenSeparators(part.text, style)}
            {big && next ? <Gap /> : null}
          </Text>
        );
      })}
    </Text>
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
                    height: Math.max(2, column.level * COLUMN),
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
    gap: 11,
    minHeight: size.spendingBar,
    paddingVertical: space["1half"],
    paddingLeft: space[3],
    paddingRight: 14,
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
    flexShrink: 0,
  },
  line: { flex: 1, flexDirection: "row", alignItems: "center", gap: 11 },
  // From 130 % text the state goes under the name, so neither breaks a word.
  lines: { flex: 1 },
  // As tall as its text: grown, it sat higher than its icon.
  nameAbove: { flexGrow: 0 },
  end: { ...objectSize("label"), flexShrink: 1, textAlign: "right" },
  endUnder: objectSize("label"),
  // The panel's paper, behind the bar's bottom corners.
  behind: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: HALF_GAP,
    height: corner.small,
  },
  under: { marginTop: -HALF_GAP, marginBottom: HALF_GAP },
  panel: {
    paddingTop: 14,
    paddingRight: 14,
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
    gap: 7,
    minHeight: 92,
    marginTop: space[3],
  },
  column: { flex: 1, gap: 3 },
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
    minHeight: 34,
  },
  rowName: { flexShrink: 1 },
});

/** A history column's amount: `amount.small` at the caption's size. */
const CAPTION_AMOUNT = [amountTextStyle("small", "real"), styles.figure];
