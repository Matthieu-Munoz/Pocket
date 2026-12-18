// The figure's digit roll (06-motion-haptics § The signature moment,
// `home.balance.local`): one column a digit, the rightmost first. Drawn only
// while it rolls; the still figure is one text.
import { lock, motion } from "@pocket/tokens";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";
import { boxNow } from "../layout-now";
import { springFor } from "../motion";
import type { ViewInstance } from "../splash/target";
import { figureGlyphs } from "./figure-glyphs";
import { rollColumns } from "./roll";

const ROLL = springFor(motion.expressive.spatialDefault);
/** The roll's time budget (06 § The signature moment: 700 ms). */
export const ROLL_MS = motion.budget.balance;

export type FigureStyle = {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  color: string;
  fontVariant: "proportional-nums"[] | "tabular-nums"[];
};

/**
 * The odometer: one column per digit, still characters between them, each
 * followed by the room it has in the still figure (`figureGlyphs`), so
 * nothing moves when that one takes its place.
 */
export function Odometer({
  from,
  to,
  euroStyle,
  centsStyle,
}: {
  from: string;
  to: string;
  euroStyle: FigureStyle;
  centsStyle: FigureStyle;
}) {
  const { fontScale, scale } = useWindowDimensions();
  // A text is as wide as whole pixels: what that adds to one, on average.
  const roundedUp = 0.5 / scale;
  const cols = rollColumns(from, to);
  const glyphs = figureGlyphs(
    to,
    euroStyle,
    centsStyle,
    euroStyle.fontVariant[0] === "tabular-nums" ? "balance" : "hero",
  );
  return (
    <View
      style={styles.odometer}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {cols.map((col, i) => {
        const glyph = glyphs[i];
        const style = {
          ...(glyph?.cents ? centsStyle : euroStyle),
          // In the margin: Android drops a lone character's own.
          letterSpacing: 0,
        };
        const spacing = (glyph?.after ?? 0) * fontScale;
        const before = spacing * SPLIT;
        const after = spacing - before - roundedUp;
        if (col.to === null || col.from === null || col.from === col.to)
          return (
            <Text
              // biome-ignore lint/suspicious/noArrayIndexKey: columns are positions
              key={i}
              style={[style, { marginLeft: before, marginRight: after }]}
            >
              {glyph?.char ?? col.char}
            </Text>
          );
        return (
          <DigitColumn
            key={`place-${col.order}`}
            from={col.from}
            to={col.to}
            order={col.order}
            style={style}
            before={before}
            after={after}
          />
        );
      })}
    </View>
  );
}

function DigitColumn({
  from,
  to,
  order,
  style,
  before,
  after,
}: {
  from: number;
  to: number;
  order: number;
  style: FigureStyle;
  before: number;
  after: number;
}) {
  const { fontScale } = useWindowDimensions();
  // A line as tall as it is drawn: Android enlarges big text less than small.
  const line = useRef<ViewInstance | null>(null);
  const [h, setH] = useState(style.lineHeight * fontScale);
  const y = useSharedValue(-from * h);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, before it rolls
  useLayoutEffect(() => {
    const drawn = boxNow(line.current).height;
    if (drawn <= 0 || Math.abs(drawn - h) < 0.5) return;
    y.value = -from * drawn;
    setH(drawn);
  }, []);
  useEffect(() => {
    y.value = withDelay(
      Math.min(
        order * motion.stagger.digit,
        ROLL_MS - motion.web.spatialDefault.duration,
      ),
      withSpring(-to * h, ROLL),
    );
  }, [to, h, order, y]);
  const strip = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
  }));
  // Wider than its digit, so one that passes by isn't cut at the sides.
  const side = style.fontSize * fontScale * SIDE;
  return (
    <View
      style={[
        styles.column,
        {
          paddingHorizontal: side,
          marginLeft: before - side,
          marginRight: after - side,
        },
      ]}
    >
      {/* The column is as wide as the digit it stops on. */}
      <Text ref={line} style={[style, styles.hidden]}>
        {to}
      </Text>
      <Animated.View style={[styles.strip, strip]}>
        {DIGITS.map((d) => (
          // As tall as its step: ten lines' rounded heights would add up.
          <Text key={d} style={[style, { height: h }]}>
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

/** From 15, Android puts half of a letter's spacing before it. */
const SPLIT = Number(Platform.Version) >= 35 ? 0.5 : 0;

/** The room at a column's sides, in em: the widest digit over the narrowest. */
const SIDE = lock.ratio.odometerSide;
const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

const styles = StyleSheet.create({
  // On one baseline, as the still figure: the cents' line is shorter.
  odometer: { flexDirection: "row", alignItems: "baseline" },
  column: { overflow: "hidden" },
  strip: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  hidden: { opacity: 0 },
});
