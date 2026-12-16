// The figure's digit roll (06-motion-haptics § The signature moment,
// `home.balance.local`): one column a digit, the rightmost first. Drawn only
// while it rolls; the still figure is one text.
import { motion } from "@pocket/tokens";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";
import { boxNow } from "../layout-now";
import { springFor } from "../motion";
import { NNBSP, separatorSpacing } from "../pocket/separator";
import type { ViewInstance } from "../splash/target";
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
  fontVariant: "tabular-nums"[];
};

/**
 * The odometer: one column per digit, still characters between them; the
 * thousands separator widened as in the still figure (03-typography § Money).
 */
export function Odometer({
  from,
  to,
  euroStyle,
  centsStyle,
  euroLength,
}: {
  from: string;
  to: string;
  euroStyle: FigureStyle;
  centsStyle: { fontFamily: string; fontSize: number; lineHeight: number };
  euroLength: number;
}) {
  const cols = rollColumns(from, to);
  return (
    <View
      style={styles.odometer}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {cols.map((col, i) => {
        const style =
          i < euroLength ? euroStyle : { ...euroStyle, ...centsStyle };
        if (col.to === null || col.from === null || col.from === col.to)
          return (
            <Text
              // biome-ignore lint/suspicious/noArrayIndexKey: columns are positions
              key={i}
              style={
                col.char === NNBSP
                  ? {
                      ...style,
                      letterSpacing: separatorSpacing(
                        style.fontSize,
                        style.letterSpacing,
                      ),
                    }
                  : style
              }
            >
              {col.char}
            </Text>
          );
        return (
          <DigitColumn
            key={`place-${col.order}`}
            from={col.from}
            to={col.to}
            order={col.order}
            style={style}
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
}: {
  from: number;
  to: number;
  order: number;
  style: FigureStyle;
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
  return (
    <View style={styles.column}>
      {/* The column is one digit's size, the widest (tabular figures). */}
      <Text ref={line} style={[style, styles.hidden]}>
        0
      </Text>
      <Animated.View style={[styles.strip, strip]}>
        {DIGITS.map((d) => (
          <Text key={d} style={style}>
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

const styles = StyleSheet.create({
  // On one baseline, as the still figure: the cents' line is shorter.
  odometer: { flexDirection: "row", alignItems: "baseline" },
  column: { overflow: "hidden" },
  strip: { position: "absolute", top: 0, left: 0, right: 0 },
  hidden: { opacity: 0 },
});
