import {
  type ActivityDuplicate,
  type ActivityFilter,
  type ActivityPocket,
  type ActivitySegment,
  formatMoney,
  ACTIVITY_COPY as SHARED,
  spokenMoney,
} from "@pocket/shared";
import { corner, lock, motion, size, space, type } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { amountFamily, textStyle } from "../fonts";
import { fadeFor, timingFor } from "../motion";
import { Pocket } from "../objects/Pocket";
import { PocketClose } from "../objects/PocketClose";
import { PocketFigure } from "../objects/PocketFigure";
import { type PocketMonth, usePocketInk } from "../objects/tone";
import { MoneyInText } from "../pocket/MoneyInText";
import { spokenSentence } from "../pocket/spoken";
import { Button } from "../system/Button";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { SharedAxis } from "../system/SharedAxis";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { ACTIVITY_COPY as C, lineLead, segmentSpoken } from "./copy";
import { activityRow, type RowContext, spokenDay } from "./days";
import type { HeaderProgress } from "./line-header-model";
import { barCut, barParts, cutSkew, partInsets, showsIcon } from "./pocket-bar";

type Props = {
  board: ActivityPocket;
  month: PocketMonth;
  filter: ActivityFilter | null;
  onFilter: (filter: ActivityFilter | null) => void;
  search?: string;
  duplicate?: ActivityDuplicate;
  ctx: RowContext;
  compare?: (pair: ActivityDuplicate) => void;
  /**
   * A weekly line's week, in the line's state (activity.md § Filtered by a
   * line: "keep their weekly progress"): _Cette semaine : 22,00 € sur 35 €_.
   */
  week?: HeaderProgress | null;
};
/** A part's new share of the bar (`activity.pocket.filter`). */
const SHARE = timingFor(motion.budget.plan);
/** The parts that aren't the one read. */
const DIMMED = 0.32;
const DIM = fadeFor(motion.expressive.effectsDefault);
/** What takes another's place in the pocket fades there. */
const inPlace = () => 0 as const;
const ring = { radius: corner.small, inside: true };
const flowIcons = {
  income: "payments",
  bills: "event_repeat",
  transfers: "swap_horiz",
} as const;
/** The lock's gap under the bar: the bar sits 60dp above the pocket's lowest point. */
const underBar = lock.space.card;

/**
 * A page's height with a bar or beside another page, so the pocket keeps its
 * height between its pages (activity.md): the title, the figure, the bar.
 */
const pageHeight =
  space[3] +
  type.titleMedium.lineHeight +
  type.amount.pocketFigure.lineHeight +
  space[4] +
  space.half +
  size.touchTarget +
  underBar;
function Segment({
  part,
  index,
  count,
  beforeRest,
  minimum,
  barWidth,
  animate,
  filter,
  onFilter,
}: {
  part: ActivitySegment;
  index: number;
  count: number;
  /** _Hors plan_'s tile comes next. */
  beforeRest: boolean;
  minimum: number;
  barWidth: number;
  animate: string | null;
} & Pick<Props, "filter" | "onFilter">) {
  const theme = useTheme();
  const ink = usePocketInk();
  // One colour per line per scheme: the row tiles' own (D16.1, FA-21).
  const colors = part.group ? theme.group(part.group.color) : null;
  const share = useSharedValue(part.share);
  const previous = useRef(animate);
  useEffect(() => {
    const changed = previous.current !== animate;
    previous.current = animate;
    share.value =
      animate && changed ? withTiming(part.share, SHARE) : part.share;
  }, [share, part.share, animate]);
  // Yoga distributes only the remaining space after applying minWidth.
  // Reserve it once, so an already wide segment keeps its true proportion.
  const style = useAnimatedStyle(() => ({
    flexGrow: barWidth
      ? Math.max(0, share.value * barWidth - minimum)
      : share.value,
  }));
  const [measured, measure] = useState<number | null>(null);
  const width = measured ?? Math.max(minimum, part.share * barWidth);
  const selected = filter === part.key;
  const level = !filter || selected ? 1 : DIMMED;
  const opacity = useSharedValue(level);
  const seen = useRef(level);
  useEffect(() => {
    if (seen.current === level) return;
    seen.current = level;
    opacity.value = withSpring(level, DIM);
  }, [opacity, level]);
  const dimming = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const first = index === 0;
  const last = index === count - 1;
  const inset = partInsets(index, count, beforeRest);
  // _Hors plan_ is the lock's outlined tile: straight, its outline on its
  // own four sides, rounded 2 and 8 on the bar's end.
  const end = corner.small;
  const tileRadius = {
    borderTopLeftRadius: first ? end : space.half,
    borderBottomLeftRadius: first ? end : space.half,
    borderTopRightRadius: last ? end : space.half,
    borderBottomRightRadius: last ? end : space.half,
  };
  return (
    <Animated.View
      onLayout={(e) => measure(e.nativeEvent.layout.width)}
      style={[styles.segment, style, { minWidth: minimum }, dimming]}
    >
      <RingPressable
        ring={{ ...ring, color: ink.content }}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={segmentSpoken(
          part.name,
          spokenMoney(part.amount),
          part.share,
        )}
        onPress={() => onFilter(selected ? null : part.key)}
        style={styles.center}
      >
        {/* Paint the cut edge on first render, even when the pager remounts. */}
        {colors ? (
          <View
            testID="activity-bar-line"
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: colors.fill,
                left: inset.left,
                right: inset.right,
                transform: [{ skewX: cutSkew() }],
                borderRightColor: ink.content,
                borderRightWidth:
                  theme.highContrast && !last ? size.fieldBorderFocus : 0,
              },
            ]}
          />
        ) : (
          <View
            testID="activity-bar-rest"
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              tileRadius,
              {
                left: first ? 0 : barCut.gap / 2,
                right: 0,
                backgroundColor: withOpacity(ink.content, 0.24),
                borderWidth: size.fieldBorder,
                borderColor: withOpacity(ink.content, 0.5),
              },
            ]}
          />
        )}
        {showsIcon(width) ? (
          <Icon
            name={part.icon as SymbolName}
            color={colors?.onFill ?? ink.content}
            size={size.iconDense}
          />
        ) : null}
      </RingPressable>
    </Animated.View>
  );
}

// Keep the painted value across the one-page / two-page change. Only
// a local filter or query counts. A background change lands quietly.
function useFigure(total: number, query: string) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(total);
  const from = useRef(total);
  const last = useRef(query);
  const animate = reduced ? null : query;
  useEffect(() => {
    const change = last.current !== query;
    last.current = query;
    if (!change || reduced || from.current === total) {
      from.current = total;
      setValue(total);
      return;
    }
    const start = performance.now(),
      initial = from.current;
    let id: number;
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / motion.budget.plan);
      from.current = Math.round(
        initial + (total - initial) * (1 - (1 - t) ** 3),
      );
      setValue(from.current);
      if (t < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [total, query, reduced]);
  return { value: reduced ? total : value, animate };
}
function Spending({
  board,
  filter,
  onFilter,
  value,
  animate,
  tall,
  week,
}: Pick<Props, "board" | "filter" | "onFilter" | "week"> & {
  value: number;
  animate: string | null;
  /** Two pages: the page keeps the pocket's height. */
  tall: boolean;
}) {
  const ink = usePocketInk();
  const flow =
    filter === "income" || filter === "bills" || filter === "transfers";
  const [barWidth, measure] = useState(0);
  const segments = barParts(board.segments);
  const bar = !flow && segments.length > 0;
  return (
    <View
      testID="activity-page"
      style={[styles.page, styles.underBar, tall || bar ? styles.tall : null]}
    >
      <View style={styles.row}>
        <View
          style={styles.flex}
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={[
            board.label,
            spokenMoney(board.total),
            board.hint && spokenSentence(board.hint),
            week
              ? `${lineLead(week.label)}${spokenMoney(week.bar.spent)}${C.editor.on}${spokenMoney(week.bar.planned)}`
              : null,
          ]
            .filter(Boolean)
            .join(", ")}
        >
          <Text style={[textStyle("titleMedium"), { color: ink.content }]}>
            {board.label}
            {!flow && board.hint ? (
              <Text style={[textStyle("bodyLarge"), { color: ink.pencil }]}>
                {" "}
                {board.hint}
              </Text>
            ) : null}
          </Text>
          <PocketFigure cents={value} kind="real" color={ink.content} />
          {week && !flow ? (
            <Text
              testID="activity-week"
              style={[textStyle("bodyLarge"), { color: ink.pencil }]}
            >
              {lineLead(week.label)}
              <MoneyInText
                style={{ color: ink.content }}
                widenWith={textStyle("bodyLarge")}
              >
                {week.spent}
              </MoneyInText>
              {C.editor.on}
              <MoneyInText widenWith={textStyle("bodyLarge")}>
                {week.planned}
              </MoneyInText>
            </Text>
          ) : null}
        </View>
        <SharedAxis at={filter ? "filtered" : "all"} direction={inPlace}>
          {filter ? (
            <PocketClose
              label={C.showAll}
              color={ink.content}
              onPress={() => onFilter(null)}
            />
          ) : null}
        </SharedAxis>
      </View>
      <SharedAxis at={flow ? "flow" : bar ? "bar" : "none"} direction={inPlace}>
        {flow ? (
          <Text style={[textStyle("bodyLarge"), { color: ink.pencil }]}>
            {board.hint}
          </Text>
        ) : bar ? (
          <View
            style={styles.bar}
            onLayout={(e) => measure(e.nativeEvent.layout.width)}
          >
            {segments.map((part, i) => (
              <Segment
                key={part.key}
                part={part}
                index={i}
                count={segments.length}
                beforeRest={segments[i + 1]?.group === null}
                barWidth={barWidth}
                minimum={
                  barWidth
                    ? Math.min(barCut.least, barWidth / segments.length)
                    : 0
                }
                animate={animate}
                filter={filter}
                onFilter={onFilter}
              />
            ))}
          </View>
        ) : null}
      </SharedAxis>
    </View>
  );
}
function Flows({ board, onFilter }: Pick<Props, "board" | "onFilter">) {
  const ink = usePocketInk();
  const text = [textStyle("titleMedium"), { color: ink.content }];
  return (
    <View testID="activity-page" style={[styles.page, styles.tall]}>
      <Text style={text}>{C.flows}</Text>
      {board.flows.map((flow) => (
        <RingPressable
          key={flow.key}
          ring={{ ...ring, color: ink.content }}
          accessibilityRole="button"
          accessibilityLabel={`${flow.name}, ${spokenMoney(flow.amount)}`}
          onPress={() => onFilter(flow.key)}
          style={styles.flow}
        >
          <Icon
            name={flowIcons[flow.key]}
            size={size.iconDense}
            color={ink.content}
          />
          <Text style={[text, styles.flex]}>{flow.name}</Text>
          <Text
            style={[
              text,
              { fontFamily: amountFamily("real", true), flexShrink: 1 },
            ]}
          >
            <MoneyInText widenWith={text}>
              {formatMoney(flow.amount, {
                sign: flow.key === "income" ? "ledger" : "none",
              })}
            </MoneyInText>
          </Text>
          <Icon
            name="chevron_right"
            size={size.iconInline}
            color={ink.pencil}
          />
        </RingPressable>
      ))}
    </View>
  );
}
export function ActivityPocketView({
  board,
  month,
  filter,
  onFilter,
  search,
  duplicate,
  ctx,
  compare,
  week = null,
}: Props) {
  const { pocket } = useTheme();
  const { value, animate } = useFigure(
    board.total,
    JSON.stringify([search, filter]),
  );
  const tall = !filter && search === undefined && board.flows.length > 0;
  const pages: { key: string; name: string; content: ReactNode }[] = [
    {
      key: "spent",
      name: C.spentThisMonth,
      content: (
        <Spending
          {...{ board, filter, onFilter, value, animate, tall, week }}
        />
      ),
    },
  ];
  if (tall)
    pages.push({
      key: "flows",
      name: C.flows,
      content: <Flows {...{ board, onFilter }} />,
    });
  const slip =
    duplicate && compare && !filter ? (
      <View
        key={duplicate.key}
        style={[styles.slip, { backgroundColor: pocket.slip }]}
      >
        <View style={styles.flex}>
          <Text style={[textStyle("titleMedium"), { color: pocket.ink }]}>
            {SHARED.duplicate.title}
          </Text>
          <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
            {activityRow(duplicate.first, ctx).primary},{" "}
            <MoneyInText widenWith={textStyle("bodyMedium")}>
              {formatMoney(duplicate.first.amount)}
            </MoneyInText>{" "}
            {spokenDay(duplicate.first.date, ctx.today)}
          </Text>
        </View>
        <Button
          variant="tonal"
          label={SHARED.duplicate.see}
          onPress={() => compare(duplicate)}
        />
      </View>
    ) : null;
  return (
    <View style={styles.wrap}>
      {/* Put away or filtered out here, the slip fades and its room closes;
          back (_Annuler_), it is at its place, under the pocket's edge. */}
      <Pocket
        pages={pages}
        month={month}
        slips={
          <RowMotion scope="duplicate" own={slip ? false : undefined}>
            {slip}
          </RowMotion>
        }
      />
    </View>
  );
}
const styles = StyleSheet.create({
  wrap: { marginHorizontal: space[4] },
  page: {
    paddingTop: space[3],
    paddingHorizontal: space[5],
    flex: 1,
  },
  tall: { minHeight: pageHeight },
  // The lock's `.gap`: with the dots' 6 and the pocket's 40, 60 under the
  // last row in every state (D16.2): a line, a search, a week shown or not.
  underBar: { paddingBottom: underBar },
  row: { flexDirection: "row", alignItems: "flex-start" },
  flex: { flex: 1, minWidth: 0 },
  bar: {
    marginTop: space[4] + space.half,
    flexDirection: "row",
    height: size.touchTarget,
    borderRadius: corner.small,
    overflow: "hidden",
  },
  // Not clipped: a cut leans half a gap past its place; the bar clips its ends.
  segment: { flexBasis: 0 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  flow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    gap: space[2],
  },
  slip: {
    marginHorizontal: space[2],
    borderTopLeftRadius: corner.large,
    borderTopRightRadius: corner.large,
    padding: space[3],
    paddingBottom: space[6],
    marginBottom: -(space[3] + space.half),
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
  },
});
