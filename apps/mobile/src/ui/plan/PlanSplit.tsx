// The bar in Plan's pocket (plan.md § Pocket; Plan lock `plan.css` `.split`):
// what is planned, in parts (_À date fixe_, _Au fil du mois_, _Épargne_), and
// the margin left, each part as wide as its share. A part is a button that
// scrolls to its band. Under the bar, each part's caption at the lock's size
// and lines, or a legend from 130 % or when a caption can't be drawn whole
// (`splitCaptions`, RC29): every part is named once, never cut in a word.
// Over the plan, the limit _tes revenus_ (or _ton budget_) on the bar.
//
// Colours (02-color § Plan's split): the parts take `planSegment*` on the
// brand pocket and their `…Future` cut in a future month's dashed pocket;
// the margin and the limit are the fixed yellow inside the brand pocket in
// both themes (`heroSwipe`, AS-06), the page's highlight outside it.
import type { LineKind, PlanSlice } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { useEffect, useState } from "react";
import {
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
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
import { type SplitNames, splitCaptions } from "./split-captions";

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

/** The captions under the parts, or the legend (`splitCaptions`). */
function Names({
  names,
  month,
  crowded,
}: {
  names: SplitNames;
  month: SplitMonth;
  crowded: (yes: boolean) => void;
}) {
  const { pocket } = useTheme();
  const color = month === "future" ? pocket.pencil : pocket.brandPencil;
  const [width, setWidth] = useState(0);
  const [drawn, setDrawn] = useState<Record<string, number>>({});
  useEffect(() => {
    if (names.kind !== "captions" || !width) return;
    const { captions } = names;
    if (captions.some((c) => drawn[c.kind] === undefined)) return;
    // Measured: a caption that reaches the next one can't be read whole.
    const edges = captions.map((c) => {
      const w = drawn[c.kind] ?? 0;
      return c.align === "right"
        ? { left: width - w, right: width }
        : { left: c.start * width, right: c.start * width + w };
    });
    crowded(
      edges.some((e, i) => {
        const next = edges[i + 1];
        return next !== undefined && e.right + sliceGap > next.left;
      }),
    );
  }, [names, width, drawn, crowded]);
  if (names.kind === "legend")
    return (
      <View
        testID="split-legend"
        importantForAccessibility="no-hide-descendants"
        style={styles.legend}
      >
        {names.items.map((item) => (
          <View key={item.kind} style={styles.legendItem}>
            <View
              style={[
                styles.swatch,
                { backgroundColor: sliceColor(item.kind, month, pocket) },
              ]}
            />
            <Text style={[boardStyle.caption, { color }]}>{item.label}</Text>
          </View>
        ))}
      </View>
    );
  const lines = Math.max(...names.captions.map((c) => c.lines.length));
  return (
    <View
      testID="split-captions"
      importantForAccessibility="no-hide-descendants"
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={{
        marginTop: space["1half"],
        height: lines * boardStyle.caption.lineHeight,
      }}
    >
      {names.captions.map((c) => (
        <View
          key={c.kind}
          onLayout={(e: LayoutChangeEvent) => {
            const w = e.nativeEvent.layout.width;
            setDrawn((d) => (d[c.kind] === w ? d : { ...d, [c.kind]: w }));
          }}
          style={[
            styles.caption,
            c.align === "right"
              ? { right: 0, alignItems: "flex-end" }
              : { left: `${c.start * 100}%` },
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
      ))}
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
  const { fontScale } = useWindowDimensions();
  // A measured crowding holds for these parts only: new shares measure again.
  const shares = slices.map((s) => `${s.kind}${s.ratio.toFixed(3)}`).join();
  const [crowdedAt, setCrowdedAt] = useState<string | null>(null);
  const planned = splitCaptions(slices, fontScale);
  const names: SplitNames =
    crowdedAt === shares
      ? {
          kind: "legend",
          items: slices.map((s) => ({ kind: s.kind, label: s.label })),
        }
      : planned;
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
      <Names
        names={names}
        month={month}
        crowded={(yes) => setCrowdedAt(yes ? shares : null)}
      />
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
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: space[3],
    rowGap: space[1],
    marginTop: space[2],
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: space[1] },
  swatch: {
    width: space[3],
    height: space[3],
    borderRadius: corner.extraSmall,
  },
});
