// Gesture 1 (`setup.tour.put-the-pay-in-the-pocket`): the pay's slip follows
// the finger; let go past `TOUR_DROP`, or tapped, it goes in with one light
// tick. Before that, or taken by the list, it goes back up. It stands behind
// the pocket, which is drawn over it.
import {
  TOUR_COPY as C,
  formatMoney,
  TOUR_DROP,
  TOUR_PAY,
} from "@pocket/shared";
import { corner, lock, motion, space } from "@pocket/tokens";
import { useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { amountTextStyle } from "../fonts";
import { springFor, timingFor } from "../motion";
import { objectTextStyle, textCut } from "../objects/object-type";
import { widenSeparators } from "../pocket/MoneyText";
import { Icon } from "../system/Icon";
import { Pressable } from "../system/Pressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { tourLock } from "./lock";

/** A finger that moved less than this is a tap. */
const slop = 5;
/** How far the finger takes the slip: up a little, down to its edge. */
const reach = { up: -6, down: 150 };
/** Behind the pocket, out of sight. */
const inside = 176;

const BACK = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};
const IN = timingFor({
  duration: motion.webStandard.spatialDefault.duration,
  easing: motion.web.exit.easing,
});
const AMOUNT = {
  ...amountTextStyle("opened", "real"),
  lineHeight: tourLock.pay.amount,
};

export function PaySlip({ onPaid }: { onPaid: () => void }) {
  const { colors, pocket, dark } = useTheme();
  const reduced = useReducedMotion();
  const from = useSharedValue(0);
  const y = useSharedValue(0);
  const gone = useRef(false);
  const paid = () => {
    if (gone.current) return;
    gone.current = true;
    onPaid();
  };
  const goIn = () => {
    "worklet";
    if (reduced) {
      scheduleOnRN(paid);
      return;
    }
    y.value = withTiming(inside, IN, (finished) => {
      "worklet";
      if (finished) scheduleOnRN(paid);
    });
  };
  const pan = usePanGesture({
    testID: "tour-pay",
    minDistance: slop,
    onBegin: (e) => {
      "worklet";
      from.value = e.absoluteY;
    },
    onUpdate: (e) => {
      "worklet";
      y.value = Math.max(
        reach.up,
        Math.min(reach.down, e.absoluteY - from.value),
      );
    },
    onDeactivate: (e) => {
      "worklet";
      if (!e.canceled && y.value > TOUR_DROP) goIn();
      else y.value = reduced ? 0 : withSpring(0, BACK);
    },
  });
  const place = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
  }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[
          styles.slip,
          {
            backgroundColor: pocket.slip,
            boxShadow: `0 ${space["1half"]}px ${tourLock.pay.blur}px ${-(space[2] + space.half)}px ${
              dark ? colors.scrim : withOpacity(pocket.brand, 0.4)
            }`,
          },
          place,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={C.paySpoken}
          onPress={goIn}
          style={styles.inside}
        >
          <View style={styles.icon}>
            <Icon name="payments" color={colors.onSurface} />
          </View>
          <View style={styles.words}>
            <Text style={[styles.name, { color: colors.onSurface }]}>
              {C.payName}
            </Text>
            <Text style={[objectTextStyle("detail"), { color: pocket.pencil }]}>
              {C.payDay}
            </Text>
          </View>
          <Text style={[AMOUNT, { color: colors.onSurface }]}>
            {widenSeparators(formatMoney(TOUR_PAY), AMOUNT)}
          </Text>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  slip: {
    position: "absolute",
    top: tourLock.pay.from,
    left: space[2],
    right: space[2],
    height: tourLock.pay.tall,
    borderRadius: corner.slip,
  },
  inside: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[3],
    paddingVertical: space[3],
    paddingHorizontal: lock.space.card,
  },
  icon: { marginTop: tourLock.pay.icon },
  words: { flex: 1 },
  name: {
    ...objectTextStyle("name"),
    fontFamily: textCut(600),
    lineHeight: tourLock.pay.name,
  },
});
