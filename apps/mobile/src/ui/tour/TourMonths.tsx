// Gesture 5, in the pocket: what the trip's pocket holds, month after month,
// under a finger or TalkBack's own adjusting; and that pocket under it,
// filling up.
import {
  TOUR_COPY as C,
  formatMoney,
  NBSP,
  pocketPath,
  TOUR_GOAL,
  TOUR_LAST_MONTH,
  TOUR_LINES,
  TOUR_MONTHS,
  tourMonthText,
  tourSaved,
} from "@pocket/shared";
import { corner, lock, motion, space, type } from "@pocket/tokens";
import { useId, useLayoutEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { ClipPath, Defs, G, Path, Rect } from "react-native-svg";
import { amountTextStyle } from "../fonts";
import { springFor } from "../motion";
import { figureFont, objectTextStyle, textCut } from "../objects/object-type";
import { widenSeparators } from "../pocket/MoneyText";
import { NNBSP } from "../pocket/separator";
import { Icon } from "../system/Icon";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { useAcross } from "./across";
import { tourLock } from "./lock";
import { Shade } from "./Shade";

const FILL = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};
const AnimatedRect = Animated.createAnimatedComponent(Rect);
/** A month the finger hasn't reached. */
const ahead = 0.28;

/** The lock's `.saved`: slanted, it isn't there yet. */
const SAVED = {
  fontFamily: figureFont("planned", "whole"),
  fontSize: type.amount.balance.fontSize,
  lineHeight: tourLock.saved.line,
  letterSpacing: type.amount.balance.fontSize * tourLock.saved.tight,
  fontVariant: ["proportional-nums" as const],
};
const EURO = {
  fontFamily: figureFont("planned", "cents"),
  fontSize: type.amount.display.fontSize,
};

export function TourMonths({
  month,
  onMonth,
}: {
  month: number;
  onMonth: (index: number) => void;
}) {
  const { pocket } = useTheme();
  const across = useAcross({
    onAt: (ratio) =>
      onMonth(
        Math.min(TOUR_LAST_MONTH, Math.floor(ratio * TOUR_MONTHS.length)),
      ),
    onStep: (by) => onMonth(month + by),
  });
  const saved = formatMoney(tourSaved(month)).replace(`${NBSP}€`, "");
  return (
    <>
      <Text
        importantForAccessibility="no"
        style={[SAVED, styles.saved, { color: pocket.onBrand }]}
      >
        {widenSeparators(saved, SAVED)}
        <Text style={EURO}>{`${NNBSP}€${NNBSP}`}</Text>
      </Text>
      <View
        {...across}
        accessibilityLabel={C.months}
        accessibilityValue={{
          min: 0,
          max: TOUR_LAST_MONTH,
          now: month,
          text: tourMonthText(month).spoken,
        }}
        style={styles.months}
      >
        {TOUR_MONTHS.map(({ short }, i) => (
          <View
            key={short}
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            style={styles.month}
          >
            <View
              style={{
                height: tourLock.months.first + tourLock.months.step * i,
              }}
            >
              <Shade
                opacity={i <= month ? 1 : ahead}
                style={[styles.bar, { backgroundColor: pocket.onBrand }]}
              />
              <Shade
                opacity={i === month ? 1 : 0}
                style={[styles.bar, { backgroundColor: pocket.heroSwipe }]}
              />
            </View>
            <Text
              // Seven side by side: the label over the figure says it in full.
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={lock.ratio.captionCap}
              style={[
                styles.name,
                i === month
                  ? { color: pocket.onBrand, fontFamily: textCut(600) }
                  : { color: pocket.brandPencil },
              ]}
            >
              {short}
            </Text>
          </View>
        ))}
      </View>
    </>
  );
}

const TRIP = TOUR_LINES.find((line) => line.key === "voyage");
const { wide, tall, corner: topRadius, arc: depth } = tourLock.goal;
const BODY = pocketPath({ width: wide, height: tall, topRadius, depth });
const GOAL_NAME = amountTextStyle("pot", "real");
const GOAL_SAVED = amountTextStyle("small", "real");

export function TourGoal({ month }: { month: number }) {
  const { colors, pocket, group } = useTheme();
  const reduced = useReducedMotion();
  const id = `goal${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const top = tall * (1 - tourSaved(month) / TOUR_GOAL);
  const level = useSharedValue(top);
  const was = useRef(top);
  useLayoutEffect(() => {
    if (was.current === top) return;
    was.current = top;
    level.value = reduced ? top : withSpring(top, FILL);
  }, [top, reduced, level]);
  const filled = useAnimatedProps(() => ({ y: level.value }));
  const { goal } = tourMonthText(month);
  if (!TRIP) return null;
  const color = group(TRIP.color);
  return (
    <View
      style={styles.goal}
      accessible
      accessibilityLabel={`${C.goalName}, ${goal}`}
    >
      <View style={styles.pocket}>
        <Svg width={wide} height={tall} style={StyleSheet.absoluteFill}>
          <Defs>
            <ClipPath id={id}>
              <Path d={BODY} />
            </ClipPath>
          </Defs>
          <G clipPath={`url(#${id})`}>
            <Rect width={wide} height={tall} fill={color.container} />
            <AnimatedRect
              width={wide}
              height={tall}
              fill={color.fill}
              animatedProps={filled}
            />
          </G>
        </Svg>
        <Icon name="flight" color={colors.onSurface} />
      </View>
      <View style={styles.words}>
        <Text style={[styles.goalName, { color: colors.onSurface }]}>
          {C.goalName}
        </Text>
        <Text style={[GOAL_SAVED, styles.goalSaved, { color: pocket.pencil }]}>
          {widenSeparators(goal, GOAL_SAVED)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  saved: {
    top: tourLock.saved.down,
    paddingTop: space.half,
    paddingHorizontal: space[5],
  },
  months: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: space["1half"],
    minHeight: tourLock.months.room,
    marginTop: space[4] - space.half,
    marginHorizontal: space[4],
  },
  month: { flex: 1, gap: space[1] },
  bar: {
    borderTopLeftRadius: corner.extraSmall,
    borderTopRightRadius: corner.extraSmall,
    borderBottomLeftRadius: tourLock.months.foot,
    borderBottomRightRadius: tourLock.months.foot,
  },
  name: {
    ...objectTextStyle("caption"),
    lineHeight: space[4] + space.half,
    textAlign: "center",
  },
  goal: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    marginTop: space[5],
    paddingHorizontal: space[1],
  },
  pocket: {
    width: wide,
    height: tall,
    alignItems: "center",
    justifyContent: "center",
  },
  words: { flex: 1 },
  goalName: {
    fontFamily: textCut(600),
    fontSize: GOAL_NAME.fontSize,
    lineHeight: space[6],
  },
  goalSaved: { fontFamily: textCut(400), lineHeight: space[6] },
});
