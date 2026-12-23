// _Où sont passés tes 2 580 €_ (reports.md § Layout): four of Home's bars,
// largest average first, the order never moving while months are read; and
// the same bar for what comes back under _Ce qui n’était pas prévu_.
//
// - `reports.month.change-the-breakdown-month`: reading a month, each level
//   eases to the month's length over 450 ms on the standard curve, from the
//   painted value (`SlantedLevel`'s `plan` timing). Still on arrival
//   (`reports.chart.open-the-report`). Reduced motion: at once.
// - `reports.detail.choose-a-group-bar-or-hors-plan`: a bar opens in place
//   (Home's `lineOpen`, `Unfold`), one at a time; the slip's colour behind
//   it and its border fade with the panel, which ends with _Voir les
//   opérations_.
import type { GroupColor } from "@pocket/shared";
import { corner, lock, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useState } from "react";
import {
  type StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { objectSize, objectTextStyle, textCut } from "../objects/object-type";
import { SlantedLevel } from "../objects/SlantedLevel";
import { Unfold } from "../objects/Unfold";
import { MoneyInText } from "../pocket/MoneyInText";
import { FadeTo } from "../system/FadeTo";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import type { PanelRow } from "./reports-model";

/** Half the room between two bars: each one's target takes it. */
const HALF_GAP = size.spendingBarGap / 2;
const AMOUNT = amountTextStyle("pot", "real");

/** A group's colours, or the neutral grey of _Hors plan_. */
function useBarColors(color: GroupColor | null) {
  const { group, colors } = useTheme();
  if (color) return group(color);
  return { fill: colors.outlineVariant, track: colors.surfaceContainerHigh };
}

export function ReportsBar({
  name,
  hint,
  icon,
  color,
  level,
  amount,
  spoken,
  open,
  onToggle,
  children,
}: {
  name: string;
  /** In pencil beside the name: _d’habitude 484 €_, _5 mois sur 5_. */
  hint: string | null;
  icon: string | null;
  color: GroupColor | null;
  level: number;
  amount: string;
  /** Said from the cents (D9). */
  spoken: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const { colors, pocket, dark, highContrast } = useTheme();
  const { fill, track } = useBarColors(color);
  const large = stacksAt(useWindowDimensions().fontScale);
  return (
    <View>
      <RingPressable
        ring={{ radius: corner.small, inside: true }}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={styles.target}
      >
        <FadeTo
          layer
          opacity={open ? 1 : 0}
          style={[styles.behind, { backgroundColor: pocket.slip }]}
        />
        <View style={[styles.bar, { backgroundColor: track }]}>
          <SlantedLevel level={level} color={fill} plan />
          {highContrast ? (
            <View
              pointerEvents="none"
              style={[
                styles.outline,
                {
                  borderColor: withOpacity(colors.onSurface, dark ? 0.4 : 0.33),
                },
              ]}
            />
          ) : null}
          <FadeTo
            layer
            opacity={open ? 1 : 0}
            style={[styles.outline, { borderColor: colors.primary }]}
          />
          {icon ? (
            <Icon
              name={icon as SymbolName}
              size={lock.size.objectIcon}
              color={colors.onSurface}
            />
          ) : null}
          <View style={[styles.words, large && styles.wordsLarge]}>
            <Text
              style={[
                objectTextStyle("name"),
                styles.name,
                { color: colors.onSurface },
              ]}
            >
              {name}
            </Text>
            {hint ? (
              <MoneyInText
                style={[objectTextStyle("caption"), { color: pocket.pencil }]}
              >
                {hint}
              </MoneyInText>
            ) : null}
          </View>
          <MoneyInText
            style={[AMOUNT, styles.amount, { color: colors.onSurface }]}
          >
            {amount}
          </MoneyInText>
        </View>
      </RingPressable>
      <View style={styles.under}>
        <Unfold open={open}>
          <View style={[styles.panel, { backgroundColor: pocket.slip }]}>
            {children}
          </View>
        </Unfold>
      </View>
    </View>
  );
}

/** One at a time, by key. */
export function useOneOpen(initial: string | null = null) {
  const [open, setOpen] = useState<string | null>(initial);
  return {
    open,
    toggle: (key: string) => setOpen((was) => (was === key ? null : key)),
    close: () => setOpen(null),
  };
}

/**
 * A row that leads to what its figure counts: the same look, a press more.
 * Without somewhere to go it is read as before.
 */
export function LeadingRow({
  onPress,
  label,
  style,
  children,
}: {
  onPress: (() => void) | null;
  /** Said for the row; its own words without one. */
  label?: string;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return onPress ? (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={style}
    >
      {children}
    </RingPressable>
  ) : (
    <View accessible accessibilityLabel={label} style={style}>
      {children}
    </View>
  );
}

/** An opened bar's rows: each line, its months as small columns, its amount. */
export function PanelRows({
  rows,
  reading,
  leads = () => null,
}: {
  rows: readonly PanelRow[];
  reading: number | null;
  /** Where a row's press goes (HZ-35, HZ-36); null: nowhere. */
  leads?: (row: PanelRow) => (() => void) | null;
}) {
  const { colors, pocket } = useTheme();
  // From 130 % text the name takes its own line, so no word breaks.
  const large = stacksAt(useWindowDimensions().fontScale);
  return (
    <View>
      {rows.map((row, i) => {
        const name = (
          <Text
            style={[
              textStyle("bodyLarge"),
              !large && styles.rowName,
              { color: colors.onSurface },
            ]}
          >
            {row.name}
          </Text>
        );
        const figures = (
          <>
            <MiniColumns row={row} reading={reading} />
            <View style={large ? styles.rowEndLarge : styles.rowEnd}>
              <MoneyInText style={[AMOUNT_SMALL, { color: colors.onSurface }]}>
                {row.amount}
              </MoneyInText>
              {row.planned ? (
                <MoneyInText
                  style={[objectTextStyle("caption"), { color: pocket.pencil }]}
                >
                  {row.planned}
                </MoneyInText>
              ) : null}
            </View>
          </>
        );
        return (
          <LeadingRow
            key={row.id}
            onPress={leads(row)}
            label={row.spoken}
            style={[
              large ? styles.rowLarge : styles.row,
              i > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderColor: pocket.divider,
              },
            ]}
          >
            {name}
            {large ? <View style={styles.row}>{figures}</View> : figures}
          </LeadingRow>
        );
      })}
    </View>
  );
}

const AMOUNT_SMALL = amountTextStyle("body", "real");

/** A line's months, drawn small: the month in progress filled to what's spent. */
function MiniColumns({
  row,
  reading,
}: {
  row: PanelRow;
  reading: number | null;
}) {
  const theme = useTheme();
  const { pocket } = theme;
  const fill =
    row.color === "highlight"
      ? pocket.highlight
      : row.color
        ? theme.group(row.color).fill
        : theme.colors.outline;
  const max = Math.max(
    1,
    ...row.months.map((m) => Math.max(m.real, m.current ? m.planned : 0)),
  );
  return (
    <View style={styles.mini} importantForAccessibility="no-hide-descendants">
      {row.months.map((m, i) => {
        const top = Math.max(m.real, m.current ? m.planned : 0);
        const part = m.current ? m.real / Math.max(1, top) : 1;
        return (
          <FadeTo
            key={m.month}
            opacity={reading !== null && reading !== i ? faded : 1}
            style={styles.miniColumn}
          >
            <View
              style={{
                height: (space[6] * Math.max(0, top)) / max,
                backgroundColor: withOpacity(fill, motion.stateLayer.dragged),
                justifyContent: "flex-end",
                borderTopLeftRadius: corner.extraSmall,
                borderTopRightRadius: corner.extraSmall,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  height: `${Math.round(part * 100)}%`,
                  backgroundColor: fill,
                }}
              />
            </View>
          </FadeTo>
        );
      })}
    </View>
  );
}

/** A month other than the one read (the pocket's columns'). */
const faded = 0.4;

const styles = StyleSheet.create({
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
  words: {
    flex: 1,
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
    columnGap: space["1half"],
  },
  wordsLarge: { flexDirection: "column", alignItems: "flex-start" },
  name: { flexShrink: 1, fontFamily: textCut(550) },
  amount: {
    ...objectSize("name"),
    fontSize: AMOUNT.fontSize,
    flexShrink: 0,
  },
  // From the bar's foot: its own height, not the target's.
  behind: {
    top: "auto",
    bottom: HALF_GAP,
    height: corner.small,
  },
  under: { marginTop: -HALF_GAP, marginBottom: HALF_GAP },
  panel: {
    paddingTop: lock.space.card,
    paddingRight: lock.space.card,
    paddingBottom: space[4],
    paddingLeft: space[3],
    borderBottomLeftRadius: corner.medium,
    borderBottomRightRadius: corner.medium,
    gap: space[3],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: lock.size.objectRow,
    paddingVertical: space[1],
  },
  rowName: { flex: 1 },
  // At least the lock's 80 dp, wider for a month's cents (_1 234,56 €_)
  // rather than wrapping them; the small columns give the room.
  rowEnd: { alignItems: "flex-end", minWidth: space[20], flexShrink: 0 },
  rowLarge: { paddingVertical: space[2], gap: space[1] },
  rowEndLarge: { alignItems: "flex-end" },
  mini: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: space.half,
    height: space[6],
  },
  miniColumn: { flex: 1, justifyContent: "flex-end" },
});
