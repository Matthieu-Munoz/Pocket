import {
  type ActivityDuplicate,
  type ActivityFilter,
  type ActivityPocket,
  type ActivitySegment,
  formatMoney,
  ACTIVITY_COPY as SHARED,
  spokenMoney,
} from "@pocket/shared";
import { corner, groups, motion, size, space, type } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { amountFamily, textStyle } from "../fonts";
import { Pocket } from "../objects/Pocket";
import { PocketFigure } from "../objects/PocketFigure";
import { type PocketMonth, usePocketInk } from "../objects/tone";
import { MoneyInText } from "../pocket/MoneyInText";
import { spokenSentence } from "../pocket/spoken";
import { Button } from "../system/Button";
import { Icon, type SymbolName } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { ACTIVITY_COPY as C, lineLead, segmentSpoken } from "./copy";
import { activityRow, type RowContext, spokenDay } from "./days";
import type { HeaderProgress } from "./line-header-model";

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
const ring = { radius: corner.small, inside: true };
const flowIcons = {
  income: "payments",
  bills: "event_repeat",
  transfers: "swap_horiz",
} as const;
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
  space[2];
/** The segments' cut leans 5°: each fill overhangs by its lean so cuts meet. */
const lean = Math.ceil((size.touchTarget / 2) * Math.tan(Math.PI / 36));

function Segment({
  part,
  minimum,
  barWidth,
  last,
  animate,
  filter,
  onFilter,
}: {
  part: ActivitySegment;
  minimum: number;
  barWidth: number;
  last: boolean;
  animate: string | null;
} & Pick<Props, "filter" | "onFilter">) {
  const theme = useTheme();
  const ink = usePocketInk();
  // Pastels stay legible on the pocket's blue in both system schemes.
  const colors = part.group
    ? groups[part.group.color][
        theme.highContrast ? "highContrastLight" : "light"
      ]
    : null;
  const share = useSharedValue(part.share);
  const previous = useRef(animate);
  useEffect(() => {
    const changed = previous.current !== animate;
    previous.current = animate;
    share.value =
      animate && changed
        ? withTiming(part.share, {
            duration: motion.budget.plan,
            easing: Easing.bezier(0.2, 0, 0, 1),
          })
        : part.share;
  }, [share, part.share, animate]);
  // Yoga distributes only the remaining space after applying minWidth.
  // Reserve it once, so an already wide segment keeps its true proportion.
  const style = useAnimatedStyle(() => ({
    flexGrow: barWidth
      ? Math.max(0, share.value * barWidth - minimum)
      : share.value,
  }));
  const selected = filter === part.key;
  return (
    <Animated.View
      style={[
        styles.segment,
        style,
        { minWidth: minimum, opacity: !filter || selected ? 1 : 0.32 },
      ]}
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
        style={[
          styles.center,
          !colors
            ? { borderWidth: size.hairline, borderColor: ink.pencil }
            : null,
        ]}
      >
        {/* Paint the cut edge on first render, even when the pager remounts. */}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: colors?.fill ?? withOpacity(ink.content, 0.22),
              left: -lean,
              right: last ? -lean : space.half,
              transform: [{ skewX: "-5deg" }],
              borderRightColor: ink.content,
              borderRightWidth: theme.highContrast ? 2 : 0,
            },
          ]}
        />
        {part.share > 0.09 ? (
          <Icon
            name={(part.group?.icon ?? "more_horiz") as SymbolName}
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
  const segments = board.segments.filter((segment) => segment.share > 0);
  const bar = !flow && segments.length > 0;
  return (
    <View
      testID="activity-page"
      style={[styles.page, tall || bar ? styles.tall : null]}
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
        {filter ? (
          <IconButton
            icon="close"
            label={C.showAll}
            color={ink.content}
            onPress={() => onFilter(null)}
          />
        ) : null}
      </View>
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
              barWidth={barWidth}
              minimum={barWidth ? Math.min(24, barWidth / segments.length) : 0}
              animate={animate}
              last={i === segments.length - 1}
              filter={filter}
              onFilter={onFilter}
            />
          ))}
        </View>
      ) : null}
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
      <View style={[styles.slip, { backgroundColor: pocket.slip }]}>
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
      <Pocket pages={pages} month={month} slips={slip} />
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
  row: { flexDirection: "row", alignItems: "flex-start" },
  flex: { flex: 1, minWidth: 0 },
  bar: {
    marginTop: space[4] + space.half,
    flexDirection: "row",
    height: size.touchTarget,
    borderRadius: corner.small,
    overflow: "hidden",
  },
  segment: { flexBasis: 0, overflow: "hidden" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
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
