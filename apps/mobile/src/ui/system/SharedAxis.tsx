// Shared axis X (06-motion § Transitions): a month, a view or a step that
// takes the place of another slides in from `offset.sharedAxis` on the side
// it lies on, on `spatialDefault`, while the old one leaves the other way
// within `exit`, both fading. `direction` says which way: +1, the new one
// lies to the end (a later month, the next step), −1 to the start, 0 a fade
// in place. Reduced motion: both fade, neither slides.
//
//   <SharedAxis at={month} direction={monthDirection}>
//     <Board month={month} … />
//   </SharedAxis>
//
// Still when first drawn and when its screen shows again, so it never plays
// on back. `enters` is for a view that is its own screen (Lignes ↔ À venir):
// the side the switch came from, read once, as it mounts. Changed again on
// the way, each content leaves from where it is painted.
//
// The leaving content is React's no more: Reanimated keeps its view for the
// exit, so its refs, effects and store reads end at once and two contents
// never run together. Its way out must be set before it is removed, so a
// change takes two commits before one paint: the old content first gets its
// exit, then the new one takes its place. The entrance is an inner view's,
// on shared values: an `entering` builder drops a layout move that comes
// while it plays (home/MonthFade), and an empty one hid Plan's first content.
import { motion } from "@pocket/tokens";
import { type ReactNode, useLayoutEffect, useMemo, useState } from "react";
import { type StyleProp, StyleSheet, type ViewStyle } from "react-native";
import Animated, {
  type ExitAnimationsValues,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { EXIT, EXIT_FADE, fadeFor, springFor } from "../motion";
import { useLastShown } from "./last-shown";
import { useReducedMotion } from "./useReducedMotion";

const SLIDE = springFor(motion.expressive.spatialDefault);
const FADE = fadeFor(motion.expressive.effectsDefault);

export type Side = -1 | 0 | 1;

export type SharedAxisProps<V extends string | number> = {
  /** Which content this is: the month, the view, the step. */
  at: V;
  direction: (from: V, to: V) => Side;
  /** Only read as it mounts; 0 or none: still. */
  enters?: Side;
  /** The content's place in its parent (`flex: 1` for a whole screen). */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

export function SharedAxis<V extends string | number>({
  at,
  direction,
  enters = 0,
  style,
  children,
}: SharedAxisProps<V>) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState<{ id: number; at: V; from: Side | null }>({
    id: 0,
    at,
    from: enters === 0 ? null : enters,
  });
  const leaving = shown.at !== at;
  const side = leaving ? direction(shown.at, at) : 0;
  const content = useLastShown(children, !leaving);
  useLayoutEffect(() => {
    if (leaving) setShown((s) => ({ id: s.id + 1, at, from: side }));
  }, [leaving, at, side]);
  const exiting = useMemo(
    () =>
      leaving
        ? exitTo(reduced ? 0 : -side * motion.offset.sharedAxis)
        : undefined,
    [leaving, reduced, side],
  );
  return (
    <Animated.View
      key={shown.id}
      exiting={exiting}
      pointerEvents={leaving ? "none" : "auto"}
      importantForAccessibility={leaving ? "no-hide-descendants" : "auto"}
      style={style}
    >
      <Entering from={shown.from} reduced={reduced}>
        {content}
      </Entering>
    </Animated.View>
  );
}

function exitTo(x: number) {
  return (_values: ExitAnimationsValues) => {
    "worklet";
    if (x === 0)
      return {
        initialValues: { opacity: 1 },
        animations: { opacity: withTiming(0, EXIT_FADE) },
      };
    return {
      initialValues: { opacity: 1, transform: [{ translateX: 0 }] },
      animations: {
        opacity: withTiming(0, EXIT_FADE),
        transform: [{ translateX: withTiming(x, EXIT) }],
      },
    };
  };
}

function Entering({
  from,
  reduced,
  children,
}: {
  from: Side | null;
  reduced: boolean;
  children: ReactNode;
}) {
  const slides = from !== null && from !== 0 && !reduced;
  const opacity = useSharedValue(from === null ? 1 : 0);
  const x = useSharedValue(slides ? from * motion.offset.sharedAxis : 0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as it mounts
  useLayoutEffect(() => {
    if (from === null) return;
    opacity.value = withSpring(1, FADE);
    if (slides) x.value = withSpring(0, SLIDE);
  }, []);
  const entering = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: x.value }],
  }));
  return (
    <Animated.View style={[styles.fill, entering]}>{children}</Animated.View>
  );
}

const styles = StyleSheet.create({
  // The place `style` gives the outer view; its own height otherwise.
  fill: { flexGrow: 1, flexShrink: 1 },
});
