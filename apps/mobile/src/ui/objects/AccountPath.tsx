// How one account gets from today's balance to the month's end
// (pocket-objects § Account path): a line of steps over its own tint, the
// final balance in pencil. The whole card is one button; the drawing is
// hidden, the name says it. With `onReadDay` (Comptes) the line also says
// which day is under the finger; without it there is nothing to read there.
import { type AccountPathView, formatMoney, pathScale } from "@pocket/shared";
import {
  corner,
  lock,
  motion,
  objectType,
  opacity,
  size,
  space,
} from "@pocket/tokens";
import { useState } from "react";
import {
  type GestureResponderEvent,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, { Line, Path } from "react-native-svg";
import { amountTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { objectSize, textCut } from "./object-type";
import { clearTop, stepBand } from "./path-label";

const LINE = lock.size.pathStroke;
/** Kept clear over the highest balance, and under the lowest for the words. */
const TOP = space["1half"];
const BOTTOM = space[10];

export type AccountPathProps = {
  view: AccountPathView;
  onPress: () => void;
  /** The day under the finger, along the line. Off by default. */
  onReadDay?: (day: AccountPathView["points"][number]["day"]) => void;
};

/** Steps through `points`: across to the next one's day, then to its balance. */
export function stepPath(points: readonly { x: number; y: number }[]): string {
  const [first, ...rest] = points;
  if (!first) return "";
  return `M${first.x} ${first.y}${rest.map((p) => `H${p.x}V${p.y}`).join("")}`;
}

export function AccountPath({ view, onPress, onReadDay }: AccountPathProps) {
  const { colors, pocket, highContrast } = useTheme();
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const height = size.pathLine;
  const { points, zero } = pathScale(view.points, {
    width,
    height,
    top: TOP,
    bottom: BOTTOM,
  });
  const line = stepPath(points);
  const planned = amountTextStyle("path", "planned");
  const word = [
    amountTextStyle("small", "real"),
    styles.word,
    { color: pocket.pencil },
  ];
  // The zero line's _0 €_, clear of the path and of the dates (D16.12): on
  // the side away from where the path starts, as web's.
  const above = (points[0]?.y ?? height) >= (zero ?? 0);
  const inset = lock.space.card;
  const [zeroBox, setZeroBox] = useState({ width: 0, height: 0 });
  const dates =
    lock.space.pathBottom + objectType.caption.lineHeight * fontScale;
  const zeroPlace =
    zero === null
      ? null
      : clearTop(
          above ? [zero - zeroBox.height, zero] : [zero, zero - zeroBox.height],
          zeroBox.height,
          stepBand(points, inset, inset + zeroBox.width, width),
          height - dates,
        );
  const read = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.locationX;
    const at = points.reduce(
      (best, p, i) =>
        Math.abs(p.x - x) < Math.abs((points[best]?.x ?? 0) - x) ? i : best,
      0,
    );
    const point = view.points[at];
    if (point) onReadDay?.(point.day);
  };
  return (
    <RingPressable
      ring={{ radius: corner.large, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={view.spoken}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
        foreground: true,
      }}
      onPress={onPress}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[
        styles.card,
        { backgroundColor: pocket.path },
        highContrast && {
          borderWidth: size.fieldBorder,
          borderColor: pocket.pencilLine,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.name}>
          {/* On the name's first line (FH-10). */}
          <View
            style={[
              styles.icon,
              { height: objectType.label.lineHeight * fontScale },
            ]}
          >
            <Icon
              name={view.icon as SymbolName}
              size={size.iconDense}
              color={colors.onSurface}
            />
          </View>
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.nameText,
              { color: colors.onSurface },
            ]}
          >
            {view.name}
          </Text>
        </View>
        <Text style={[planned, styles.planned, { color: pocket.pencil }]}>
          {widenSeparators(view.planned, planned)}
        </Text>
      </View>
      {view.belowZero ? (
        <Text style={[styles.below, { color: colors.onSurface }]}>
          {view.belowZero}
        </Text>
      ) : null}
      <View style={styles.drawing}>
        {width > 0 && points.length > 0 ? (
          <View
            testID="path-line"
            pointerEvents={onReadDay ? "auto" : "none"}
            onTouchStart={onReadDay ? read : undefined}
            onTouchMove={onReadDay ? read : undefined}
            importantForAccessibility="no-hide-descendants"
            style={StyleSheet.absoluteFill}
          >
            <Svg width={width} height={height}>
              <Path
                d={`${line}V${height}H0Z`}
                fill={pocket.pathLine}
                fillOpacity={opacity.pathTint}
              />
              {zero === null ? null : (
                <Line
                  x1={0}
                  x2={width}
                  y1={zero}
                  y2={zero}
                  // Soft and dotted, as web's: a mark, not a rule (FX-11).
                  stroke={pocket.pencilLine}
                  strokeWidth={size.strokeObject}
                  strokeDasharray={[size.hairline, space[1]]}
                  strokeLinecap="round"
                />
              )}
              <Path
                d={line}
                fill="none"
                stroke={pocket.pathLine}
                strokeWidth={LINE}
                strokeLinejoin="round"
              />
            </Svg>
            {zeroPlace ? (
              <Text
                testID="path-zero-label"
                onLayout={(e) => setZeroBox(e.nativeEvent.layout)}
                style={[
                  word,
                  styles.zero,
                  {
                    top: zeroPlace.top,
                    backgroundColor: zeroPlace.backed ? pocket.path : undefined,
                  },
                ]}
              >
                {widenSeparators(formatMoney(0), word)}
              </Text>
            ) : null}
          </View>
        ) : null}
        <View style={styles.ends}>
          <Text style={word}>{view.from}</Text>
          <Text style={word}>{view.to}</Text>
        </View>
      </View>
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: size.pathCard,
    borderRadius: corner.large,
    overflow: "hidden",
  },
  header: {
    flexGrow: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    columnGap: space[3],
    paddingTop: lock.space.cardTop,
    paddingHorizontal: lock.space.card,
  },
  name: {
    flexDirection: "row",
    alignItems: "flex-start",
    flexShrink: 1,
    gap: lock.space.gap,
  },
  // The label's size at the name's weight, as the lock sets it.
  nameText: {
    ...objectSize("label"),
    flexShrink: 1,
    fontFamily: textCut(500),
  },
  icon: { justifyContent: "center" },
  planned: { marginTop: lock.space.tight },
  // Ink at the detail size, medium, as web sets it (FH-08).
  below: {
    ...objectSize("detail"),
    fontFamily: textCut(500),
    paddingHorizontal: lock.space.card,
    paddingTop: space.half,
  },
  drawing: { minHeight: size.pathLine, justifyContent: "flex-end" },
  ends: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: lock.space.card,
    paddingBottom: lock.space.pathBottom,
  },
  word: objectSize("caption"),
  zero: { position: "absolute", start: lock.space.card },
});
