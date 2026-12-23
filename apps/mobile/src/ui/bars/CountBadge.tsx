// A large (count) badge on a 24dp icon's top-end corner (decorative: the tab
// says it). Its figure keeps its size at large text: the circle is 16dp, and
// the line height, which `maxFontSizeMultiplier` doesn't cap, pushed the
// figure out of it at 200 % (G-9).
//
// No layout animation (`entering`): on a cold start its frames can all run
// before the view is mounted, Reanimated drops them, and the badge stayed at
// scale 0 for as long as the app ran (G-35). It is drawn whole, and only a new
// badge pops. Later counts cross-fade inside the same mounted badge, and the
// last one shrinks away (`exit`; reduced motion: fades).
import { corner, motion, size, space } from "@pocket/tokens";
import { useLayoutEffect, useRef, useState } from "react";
import { StyleSheet, Text } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { textStyle } from "../fonts";
import { EXIT, EXIT_FADE, fadeFor, springFor } from "../motion";
import { CrossFade } from "../system/CrossFade";
import { useLastShown } from "../system/last-shown";
import { useTheme } from "../theme";

const POP = springFor(motion.expressive.spatialFast);
/** Opacity, which reduced motion keeps (06-motion § Reduced motion). */
const FADE = fadeFor(motion.expressive.effectsDefault);

/**
 * Whether the badge's label is a change the owner sees. `undefined`: nothing
 * read yet (the store is opening), so the first count simply shows.
 */
export function badgePops(
  before: string | null | undefined,
  now: string | null,
): boolean {
  return before === null && now !== null;
}

export function CountBadge({
  label,
  ...rest
}: {
  /** Null: nothing to count. */
  label: string | null;
  /** `badgePops` when the badge first mounts. */
  pops: boolean;
  reduced: boolean;
}) {
  const here = label !== null;
  const last = useLastShown(label, here);
  const [drawn, setDrawn] = useState(here);
  if (here && !drawn) setDrawn(true);
  if (!drawn || last === null) return null;
  return (
    <Badge label={last} here={here} onGone={() => setDrawn(false)} {...rest} />
  );
}

function Badge({
  label,
  here,
  onGone,
  pops,
  reduced,
}: {
  label: string;
  here: boolean;
  onGone: () => void;
  /** `badgePops` when the badge first mounts. */
  pops: boolean;
  reduced: boolean;
}) {
  const { pocket } = useTheme();
  const shown = useSharedValue(pops ? 0 : 1);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, on mount
  useLayoutEffect(() => {
    if (pops) shown.value = withSpring(1, reduced ? FADE : POP);
  }, []);
  const was = useRef(here);
  // biome-ignore lint/correctness/useExhaustiveDependencies: as it leaves or comes back
  useLayoutEffect(() => {
    if (was.current === here) return;
    was.current = here;
    if (here) {
      shown.value = withSpring(1, reduced ? FADE : POP);
      return;
    }
    shown.value = withTiming(0, reduced ? EXIT_FADE : EXIT);
    const timer = setTimeout(onGone, EXIT.duration);
    return () => clearTimeout(timer);
  }, [here]);
  const pop = useAnimatedStyle(() => ({
    opacity: reduced ? shown.value : 1,
    transform: [{ scale: reduced ? 1 : shown.value }],
  }));
  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.badge, { backgroundColor: pocket.brand }, pop]}
    >
      <CrossFade quiet value={label} align="center">
        <Text
          allowFontScaling={false}
          style={[
            textStyle("labelSmall"),
            styles.figure,
            { color: pocket.onBrand },
          ]}
        >
          {label}
        </Text>
      </CrossFade>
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
