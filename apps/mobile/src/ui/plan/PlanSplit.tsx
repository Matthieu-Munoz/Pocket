// The bar in Plan's pocket (plan.md § Pocket; Plan lock `plan.css` `.split`):
// what is planned, in parts (_À date fixe_, _Au fil du mois_, _Épargne_), and
// the margin left, each part as wide as its share. A part is a button that
// scrolls to its band. Under the bar, each part's caption at the lock's size
// and lines; one that doesn't fit its part goes a row under it, the last
// aligns to the bar's end (`splitCaptions`, `placeCaptions`; no dot legend,
// D16.13, FV-01): every part is named once, never cut in a word, never two
// on one x.
// Over the plan, the limit _tes revenus_ (or _ton budget_) on the bar.
//
// Colours (02-color § Plan's split): the parts take `planSegment*` on the
// brand pocket and their `…Future` cut in a future month's dashed pocket;
// the margin and the limit are the fixed yellow inside the brand pocket in
// both themes (`heroSwipe`, AS-06), the page's highlight outside it.
import type { LineKind, PlanSlice } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { SlantedLevel } from "../objects/SlantedLevel";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import type { Theme } from "../theme-map";
import { boardRing, boardStyle } from "./board-style";
import { PLAN_COPY } from "./copy";
import {
  placeCaptions,
  type SplitNames,
  splitCaptions,
} from "./split-captions";

export type SplitMonth = "past" | "current" | "future";

const timing = {
  duration: motion.budget.plan,
  easing: Easing.bezier(0.2, 0, 0, 1),
};
/** The lock's bar: 44 high, parts 3 apart, none under 3 wide. */
const sliceHeight = space[10] + space[1];
const sliceGap = space.half + size.hairline;
/** The limit's line reaches 8 above the bar and 8 under it. */
const limitHeight = sliceHeight + space[4];

const SEGMENT = {
  bill: ["planSegmentBill", "planSegmentBillFuture"],
  spending: ["planSegmentSpending", "planSegmentSpendingFuture"],
  savings: ["planSegmentSavings", "planSegmentSavingsFuture"],
} as const;

/** A part's colour: its segment role, the margin's yellow inside the pocket. */
export function sliceColor(
  kind: PlanSlice["kind"],
  month: SplitMonth,
  pocket: Theme["pocket"],
): string {
  const future = month === "future";
  if (kind === "margin") return future ? pocket.highlight : pocket.heroSwipe;
  const roles = kind === "income" ? SEGMENT.bill : SEGMENT[kind];
  return pocket[roles[future ? 1 : 0]];
}

function Slice({
  slice,
  month,
  jump,
  animate,
}: {
  slice: PlanSlice;
  month: SplitMonth;
  jump: (kind: LineKind) => void;
  animate: boolean;
}) {
  const { pocket } = useTheme();
  const { kind, spoken, ratio } = slice;
  const fraction = useSharedValue(ratio);
  useEffect(() => {
    fraction.value = animate ? withTiming(ratio, timing) : ratio;
  }, [animate, fraction, ratio]);
  const grow = useAnimatedStyle(() => ({ flexGrow: fraction.value }));
  const bar = (
    <View style={styles.slice}>
      <SlantedLevel
        level={1}
        cut={kind !== "margin"}
        color={sliceColor(kind, month, pocket)}
      />
    </View>
  );
  return (
    <Animated.View style={[grow, styles.part]}>
      {kind === "margin" ? (
        <View accessibilityLabel={spoken}>{bar}</View>
      ) : (
        <RingPressable
          accessibilityRole="button"
          accessibilityLabel={spoken}
          ring={{
            ...boardRing,
            color: month === "future" ? pocket.action : pocket.onBrand,
          }}
          onPress={() => jump(kind)}
        >
          {bar}
        </RingPressable>
      )}
    </Animated.View>
  );
}

/** The captions under the parts; one that doesn't fit its part goes a row
 * under it (FV-01), the rows stacked without ticks. */
function Names({ names, month }: { names: SplitNames; month: SplitMonth }) {
  const { pocket } = useTheme();
  const color = month === "future" ? pocket.pencil : pocket.brandPencil;
  const [width, setWidth] = useState(0);
  const [drawn, setDrawn] = useState<Record<string, number>>({});
  const { captions } = names;
  const measured =
    width > 0 && captions.every((c) => drawn[c.kind] !== undefined);
  const placed = measured
    ? placeCaptions(captions, width, drawn, sliceGap)
    : null;
  const lineHeight = boardStyle.caption.lineHeight;
  // Each row as tall as its tallest caption; a row sits under the one above.
  const rowLines: number[] = [];
  captions.forEach((c, i) => {
    const row = placed?.[i]?.row ?? 0;
    rowLines[row] = Math.max(rowLines[row] ?? 0, c.lines.length);
  });
  const tops: number[] = [];
  let height = 0;
  for (let r = 0; r < rowLines.length; r++) {
    tops[r] = height;
    height += (rowLines[r] ?? 0) * lineHeight;
  }
  return (
    <View
      testID="split-captions"
      importantForAccessibility="no-hide-descendants"
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={{ marginTop: space["1half"], height }}
    >
      {captions.map((c, i) => {
        const at = placed?.[i];
        return (
          <View
            key={c.kind}
            onLayout={(e: LayoutChangeEvent) => {
              // Measured whole, from the bar's start, before it is placed.
              if (placed) return;
              const w = e.nativeEvent.layout.width;
              setDrawn((d) => (d[c.kind] === w ? d : { ...d, [c.kind]: w }));
            }}
            style={[
              styles.caption,
              at === undefined
                ? { left: 0, opacity: 0 }
                : {
                    left: at.left,
                    top: tops[at.row] ?? 0,
                    width: drawn[c.kind],
                  },
            ]}
          >
            {c.lines.map((line) => (
              <Text
                key={line}
                numberOfLines={1}
                style={[boardStyle.caption, { color }]}
              >
                {line}
              </Text>
            ))}
          </View>
        );
      })}
    </View>
  );
}

export function PlanSplit({
  slices,
  marker,
  limit,
  month,
  animate,
  jump,
}: {
  slices: PlanSlice[];
  /** Where the money in ends on a bar that goes past it, 0..1. */
  marker: number | null;
  /** The limit's words: _tes revenus_, or _ton budget_ with an opening. */
  limit: string;
  month: SplitMonth;
  animate: boolean;
  jump: (kind: LineKind) => void;
}) {
  const { pocket } = useTheme();
  const names = splitCaptions(slices);
  const inside = month !== "future";
  const limitColor = inside ? pocket.heroSwipe : pocket.highlight;
  return (
    <View
      style={{ marginTop: marker === null ? space[4] : space[10] - space.half }}
    >
      <View style={styles.bar}>
        {slices.map((slice) => (
          <Slice
            slice={slice}
            month={month}
            key={slice.kind}
            jump={jump}
            animate={animate}
          />
        ))}
      </View>
      {marker !== null ? (
        <View
          pointerEvents="none"
          style={[
            styles.marker,
            { left: `${marker * 100}%`, backgroundColor: limitColor },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              boardStyle.caption,
              styles.flag,
              {
                backgroundColor: limitColor,
                color: inside ? pocket.onHeroSwipe : pocket.onHighlight,
              },
              marker < 0.45 ? { left: 0 } : { right: 0 },
            ]}
          >
            {limit}
          </Text>
        </View>
      ) : null}
      <Names names={names} month={month} />
    </View>
  );
}

/** _tes revenus_, or _ton budget_ when the month starts with money. */
export const limitWords = (opening: number) =>
  opening ? PLAN_COPY.limitBudget : PLAN_COPY.limitIncome;

const styles = StyleSheet.create({
  bar: { flexDirection: "row", gap: sliceGap },
  part: { flexBasis: 0, minWidth: sliceGap },
  slice: {
    height: sliceHeight,
    overflow: "hidden",
    borderRadius: corner.extraSmall,
  },
  caption: { position: "absolute", top: 0 },
  marker: {
    position: "absolute",
    top: -space[2],
    width: space.half,
    height: limitHeight,
  },
  flag: {
    position: "absolute",
    top: -space[4],
    paddingHorizontal: space["1half"],
    borderRadius: corner.extraSmall,
  },
});
