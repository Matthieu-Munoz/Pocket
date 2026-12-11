// One coming month (pocket-components § Coming month row; ahead.md § Android
// layout, § States, § Accessibility). The month `titleMedium` and, on the
// same line and end-aligned, _Marge prévue_ `bodyMedium` with the margin
// `amount.title` in pencil (the pair wraps to a second line together, still
// end-aligned); the pencil bar on the list's shared scale, no track, hidden
// from TalkBack; _Revenus_ and _Dépenses prévues_ `bodySmall` with pencil
// amounts; the projection chips (labels: they do nothing on tap); the
// negative and short sentences under the bar. The row is one focus stop with
// button role and the pressed state layer of the app's other tappable rows;
// a tap opens the month on Home.
import { formatMoney, type MonthKey } from "@pocket/shared";
import { corner, motion, space } from "@pocket/tokens";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";
import Svg, { Defs, Line, Pattern, Rect } from "react-native-svg";
import { amountTextStyle, textStyle } from "../fonts";
import { springFor } from "../motion";
import { Icon } from "../system/Icon";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import {
  AHEAD_COPY,
  type BarGeometry,
  barAnimation,
  barEdges,
  barFirstEdges,
  barLayers,
  type ComingMonthRowView,
} from "./ahead-model";

/** Bars grow and morph on the standard spatial spring (no overshoot). */
const GROW = springFor(motion.standard.spatialDefault);

const BAR = 6;
const OUTLINE = 1.5;
const CHIP_ICON = 18;

export function ComingMonthRow({
  row,
  index = 0,
  onOpen,
}: {
  row: ComingMonthRowView;
  /** The row's place in the list: its bar grows `stagger-list` after the one above. */
  index?: number;
  onOpen: (month: MonthKey) => void;
}) {
  const theme = useTheme();
  const muted = theme.colors.onSurfaceVariant;
  const pencil = theme.pocket.pencil;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={row.spoken}
      onPress={() => onOpen(row.month)}
      android_ripple={{
        color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
      }}
      style={styles.row}
    >
      <View style={styles.head}>
        <Text style={[textStyle("titleMedium"), { color: theme.pocket.ink }]}>
          {row.title}
        </Text>
        <View style={styles.margin}>
          <Text style={[textStyle("bodyMedium"), { color: muted }]}>
            {AHEAD_COPY.margin}
          </Text>
          <Text
            style={[amountTextStyle("title", "planned"), { color: pencil }]}
          >
            {row.marginText}
          </Text>
        </View>
      </View>
      <PencilBar bar={row.bar} month={row.month} index={index} />
      {row.notes.map((note) => (
        <Text key={note} style={[textStyle("bodyMedium"), { color: muted }]}>
          {note}
        </Text>
      ))}
      <View style={styles.totals}>
        <View style={styles.pair}>
          <Text style={[textStyle("bodySmall"), { color: muted }]}>
            {AHEAD_COPY.income}
          </Text>
          <Text
            style={[amountTextStyle("small", "planned"), { color: pencil }]}
          >
            {formatMoney(row.income)}
          </Text>
        </View>
        <View style={styles.pair}>
          <Text style={[textStyle("bodySmall"), { color: muted }]}>
            {AHEAD_COPY.expenses}
          </Text>
          <Text
            style={[amountTextStyle("small", "planned"), { color: pencil }]}
          >
            {formatMoney(row.expenses)}
          </Text>
        </View>
      </View>
      {row.chips.length > 0 ? (
        <View style={styles.chips}>
          {row.chips.map((chip) => (
            <View
              key={chip.text}
              style={[styles.chip, { borderColor: theme.pocket.pencilLine }]}
            >
              <Icon name={chip.icon} color={muted} size={CHIP_ICON} />
              <Text style={[textStyle("labelMedium"), { color: muted }]}>
                {chip.text}
              </Text>
            </View>
          ))}
          {row.more > 0 ? (
            <View
              style={[styles.chip, { borderColor: theme.pocket.pencilLine }]}
            >
              <Text style={[textStyle("labelMedium"), { color: muted }]}>
                {`+${row.more}`}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * The pencil bar: 1.5dp `pencilLine` outline, `pencilHatch` 45° hatch, no
 * fill, no track; with a negative month somewhere, a 1px `outline` zero line.
 * It grows from zero on first display (`standard.spatial.default`, rows
 * `stagger-list` apart) and morphs to a changed plan; reduced motion: at its
 * value at once (ahead.md § Motion).
 */
function PencilBar({
  bar,
  month,
  index,
}: {
  bar: BarGeometry;
  month: MonthKey;
  index: number;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const window = useWindowDimensions();
  const id = `hatch-${month}`;
  const pct = (n: number) => `${(n * 100).toFixed(4)}%`;
  // The edges animate, never a width (barLayers): from nothing at the anchor
  // on first display, then from wherever they are to a changed plan.
  const [rowWidth, setRowWidth] = useState(0);
  const first = barFirstEdges(bar, reduced);
  const left = useSharedValue(first.left);
  const right = useSharedValue(first.right);
  const shown = useRef(false);
  const { left: toLeft, right: toRight } = barEdges(bar);
  // The grow and its stagger start once the row is measured (barAnimation).
  const measured = rowWidth > 0;
  useEffect(() => {
    const how = barAnimation(!shown.current, reduced, index, measured);
    if (how === "wait") return;
    shown.current = true;
    if (how === null) {
      left.value = toLeft;
      right.value = toRight;
      return;
    }
    left.value = withDelay(how.delay, withSpring(toLeft, GROW));
    right.value = withDelay(how.delay, withSpring(toRight, GROW));
  }, [toLeft, toRight, reduced, index, measured, left, right]);
  const clip = useAnimatedStyle(
    () => barLayers(left.value, right.value, rowWidth).clip,
  );
  const slide = useAnimatedStyle(
    () => barLayers(left.value, right.value, rowWidth).slide,
  );
  const cap = useAnimatedStyle(
    () => barLayers(left.value, right.value, rowWidth).cap,
  );
  const outline = [styles.outline, { borderColor: theme.pocket.pencilLine }];
  return (
    <View
      testID="coming-bar"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}
      style={styles.bar}
    >
      <Animated.View
        testID="coming-bar-clip"
        pointerEvents="none"
        style={[styles.layer, clip]}
      >
        <Animated.View testID="coming-bar-grow" style={[styles.layer, slide]}>
          {/* The hatch spans the window and the fill clips it. */}
          <Svg width={window.width} height={BAR} style={styles.hatch}>
            <Defs>
              <Pattern
                id={id}
                patternUnits="userSpaceOnUse"
                width={4}
                height={4}
                patternTransform="rotate(45)"
              >
                <Line
                  x1={0}
                  y1={0}
                  x2={0}
                  y2={4}
                  stroke={theme.pocket.pencilHatch}
                  strokeWidth={OUTLINE}
                />
              </Pattern>
            </Defs>
            <Rect
              x={0}
              y={0}
              width={window.width}
              height={BAR}
              fill={`url(#${id})`}
            />
          </Svg>
          <View
            testID="coming-bar-outline"
            pointerEvents="none"
            style={outline}
          />
          <Animated.View
            testID="coming-bar-cap"
            pointerEvents="none"
            style={[outline, cap]}
          />
        </Animated.View>
      </Animated.View>
      {bar.zero !== null ? (
        <View
          style={[
            styles.zero,
            {
              left: pct(bar.zero) as `${number}%`,
              backgroundColor: theme.colors.outline,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[2],
  },
  head: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "baseline",
    columnGap: space[4],
  },
  margin: {
    marginStart: "auto",
    flexDirection: "row",
    alignItems: "baseline",
    gap: space[2],
  },
  bar: { height: BAR, justifyContent: "center" },
  layer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: BAR,
    borderRadius: BAR / 2,
    overflow: "hidden",
  },
  hatch: { position: "absolute", top: 0, left: 0 },
  outline: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: OUTLINE,
    borderRadius: BAR / 2,
  },
  zero: {
    position: "absolute",
    top: -space[1],
    bottom: -space[1],
    width: 1,
  },
  totals: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: space[6],
  },
  pair: { flexDirection: "row", gap: space[1] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  chip: {
    minHeight: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    paddingHorizontal: space[2],
    borderWidth: OUTLINE,
    borderStyle: "dashed",
    borderRadius: corner.small,
  },
});
