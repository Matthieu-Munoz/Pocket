// The star that puts an account on Home (accounts.md § The star): a toggle,
// the pocket with its star (07-iconography § The star). The main account's is
// always on: a press says so instead.
import { type Id, POCKET_STAR, STAR_COPY } from "@pocket/shared";
import { motion, size } from "@pocket/tokens";
import { useLayoutEffect, useRef, useState } from "react";
import { type StyleProp, StyleSheet, type ViewStyle } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { springFor } from "../motion";
import { localApi as api } from "../plan/pocket-store";
import { writeErrorMessage } from "../plan/useOnline";
import { settle } from "../settle";
import { RingPressable } from "../system/RingPressable";
import { useSnackbar } from "../system/snackbar";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

/** What a press does, for the button and the row's TalkBack action. */
export function useStar(
  account: { id: Id; name: string; starred: boolean },
  main: boolean,
) {
  const snackbar = useSnackbar();
  const action = useRef(0);
  const [reward, setReward] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a reused detail header must forget the prior account's pending acknowledgement
  useLayoutEffect(() => {
    action.current++;
    setReward(0);
  }, [account.id, main]);
  return {
    reward: main ? 0 : reward,
    on: main || account.starred,
    label: main ? STAR_COPY.main(account.name) : STAR_COPY.star(account.name),
    toggle: () => {
      if (main) {
        snackbar.show({ message: STAR_COPY.main(account.name) });
        return;
      }
      const id = ++action.current;
      settle(
        api.accountsStar({
          params: { id: account.id },
          body: { starred: !account.starred },
        }),
        {
          done: () => {
            if (!account.starred && action.current === id) setReward(id);
          },
          failed: (e) => snackbar.show({ message: writeErrorMessage(e) }),
        },
      );
    },
  };
}

const TINT = {
  ...springFor(motion.expressive.effectsFast),
  reduceMotion: ReduceMotion.Never,
};
const STAR_SPRING = springFor(motion.expressive.spatialFast);

export function StarButton({
  star,
  style,
}: {
  star: ReturnType<typeof useStar>;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, pocket } = useTheme();
  const { on, reward } = star;
  const reduced = useReducedMotion();
  const played = useRef(0);
  const scale = useSharedValue(1);
  useLayoutEffect(() => {
    const joined = on && reward > 0 && reward !== played.current;
    if (on) played.current = reward;
    if (reduced) scale.value = 1;
    else if (joined)
      scale.value = withSequence(
        withSpring(0.88, STAR_SPRING),
        withSpring(1, STAR_SPRING),
      );
    else if (!on) scale.value = withSpring(1, STAR_SPRING);
  }, [on, reduced, scale, reward]);
  const fill = useSharedValue(on ? 1 : 0);
  useLayoutEffect(() => {
    fill.value = withSpring(on ? 1 : 0, TINT);
  }, [on, fill]);
  const outline = useAnimatedStyle(() => ({ opacity: 1 - fill.value }));
  const filled = useAnimatedStyle(() => ({ opacity: fill.value }));
  const styleStar = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const muted = colors.onSurfaceVariant;
  return (
    <RingPressable
      ring={{ radius: size.touchTarget / 2, inside: true }}
      onPress={star.toggle}
      accessibilityRole="switch"
      accessibilityLabel={star.label}
      accessibilityState={{ checked: on }}
      android_ripple={{
        color: withOpacity(muted, motion.stateLayer.pressed),
        borderless: true,
        radius: size.touchTarget / 2,
      }}
      style={[styles.button, style]}
    >
      <Animated.View pointerEvents="none" style={styleStar}>
        {[false, true].map((selected) => (
          <Animated.View
            key={String(selected)}
            style={selected ? [StyleSheet.absoluteFill, filled] : outline}
          >
            <Svg
              width={24}
              height={24}
              viewBox={POCKET_STAR.viewBox}
              accessible={false}
              importantForAccessibility="no-hide-descendants"
            >
              <Path
                d={POCKET_STAR.bar}
                fill={selected ? pocket.heroSwipe : muted}
              />
              <Path
                d={POCKET_STAR.body}
                fill={selected ? colors.primary : "none"}
                stroke={selected ? "none" : muted}
                strokeWidth={POCKET_STAR.stroke}
              />
              <Path
                d={POCKET_STAR.star}
                fill={selected ? pocket.heroSwipe : muted}
              />
            </Svg>
          </Animated.View>
        ))}
      </Animated.View>
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: size.touchTarget,
    height: size.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
});
