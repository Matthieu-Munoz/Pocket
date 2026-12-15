// A large (count) badge on a 24dp icon's top-end corner (decorative: the tab
// says it). Its figure keeps its size at large text: the circle is 16dp, and
// the line height, which `maxFontSizeMultiplier` doesn't cap, pushed the
// figure out of it at 200 % (G-9).
//
// No layout animation (`entering`): on a cold start its frames can all run
// before the view is mounted, Reanimated drops them, and the badge stayed at
// scale 0 for as long as the app ran (G-35). It is drawn whole, and a count
// that changes while the dock shows pops on a shared value.
import { corner, motion, size, space } from "@pocket/tokens";
import { useLayoutEffect } from "react";
import { StyleSheet, Text } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";

const POP = springFor(motion.expressive.spatialFast);
/** Opacity, which reduced motion keeps (06-motion § Reduced motion). */
const FADE = {
  ...springFor(motion.expressive.effectsDefault),
  reduceMotion: ReduceMotion.Never,
};

/**
 * Whether the badge's label is a change the owner sees. `undefined`: nothing
 * read yet (the store is opening), so the first count simply shows.
 */
export function badgePops(
  before: string | null | undefined,
  now: string | null,
): boolean {
  return before !== undefined && now !== null && now !== before;
}

export function CountBadge({
  label,
  pops,
  reduced,
}: {
  label: string;
  /** `badgePops` as this label mounts; the dock keys the badge by its label. */
  pops: boolean;
  reduced: boolean;
}) {
  const { colors } = useTheme();
  const shown = useSharedValue(pops ? 0 : 1);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, on mount
  useLayoutEffect(() => {
    if (pops) shown.value = withSpring(1, reduced ? FADE : POP);
  }, []);
  const pop = useAnimatedStyle(() => ({
    opacity: reduced ? shown.value : 1,
    transform: [{ scale: reduced ? 1 : shown.value }],
  }));
  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.badge, { backgroundColor: colors.primary }, pop]}
    >
      <Text
        allowFontScaling={false}
        style={[
          textStyle("labelSmall"),
          styles.figure,
          { color: colors.onPrimary },
        ]}
      >
        {label}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: "absolute",
    // M3: the top `space.1` above the icon's, the start 12dp before its end.
    top: -space[1],
    start: size.icon - space[3],
    minWidth: size.badge,
    height: size.badge,
    paddingHorizontal: space[1],
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  },
  figure: { textAlign: "center" },
});
