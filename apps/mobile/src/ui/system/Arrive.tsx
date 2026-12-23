// Screen arrival (06-motion § Screen arrival, `controls.arrival.*`): the rows
// of a screen rise `offset.arrive` and fade in, top to bottom, `stagger.list`
// apart, the ninth and the next with the eighth. `Arrival` goes once around
// the screen's content and decides when (screen-arrival-logic: opening, a
// change of tab, the content after its skeleton; never on back, a refresh or
// a sync). `Arrive` goes around each row or block, with its place from the
// top.
//
//   <Arrival ready={data !== null}>
//     <Arrive index={0}><Hero /></Arrive>
//     {rows.map((row, i) => <Arrive key={row.id} index={i + 1}>…</Arrive>)}
//   </Arrival>
//
// A row that mounts after its screen arrived (a scroll, a sync, a fold) is at
// its place. Touches land from the first frame. Bars and charts inside stay
// at their value (motion round, M3). Reduced motion: no stagger, no rise,
// one 150 ms fade of them all.
import { motion } from "@pocket/tokens";
import {
  createContext,
  type ReactNode,
  type RefObject,
  use,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { fadeFor, springFor, timedFadeFor } from "../motion";
import { arrivalDelay } from "../plan/choreography";
import { arrivalAfter, NOT_SHOWN } from "./screen-arrival-logic";
import { useBackNow, useScreenShown } from "./screen-shown";
import { useReducedMotion } from "./useReducedMotion";

const RISE = springFor(motion.standard.spatialDefault);
const FADE = fadeFor(motion.expressive.effectsDefault);
const TOGETHER = timedFadeFor(motion.web.exit.duration);

type Run = {
  /** The arrival playing, or the last one played. */
  run: number;
  /** The last one whose rows have all mounted. */
  mounted: RefObject<number>;
};
const RunContext = createContext<Run>({ run: 0, mounted: { current: 0 } });

export function Arrival({
  ready = true,
  children,
}: {
  /** False while the screen shows its skeleton. */
  ready?: boolean;
  children: ReactNode;
}) {
  const { focused, chosen } = useScreenShown();
  const back = useBackNow(focused);
  const [state, setState] = useState(NOT_SHOWN);
  const next = arrivalAfter(state, { ready, focused, chosen, back: back() });
  if (next !== state) setState(next);
  const { run } = state;
  const mounted = useRef(0);
  // After the rows' own effects: from now on a new row is a later one.
  useEffect(() => {
    mounted.current = run;
  }, [run]);
  const value = useMemo(() => ({ run, mounted }), [run]);
  return <RunContext value={value}>{children}</RunContext>;
}

export function Arrive({
  index,
  style,
  children,
}: {
  /** Its place on the screen, 0 at the top. */
  index: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { run, mounted } = use(RunContext);
  const reduced = useReducedMotion();
  const [comesWithScreen] = useState(() => run !== mounted.current);
  const opacity = useSharedValue(comesWithScreen ? 0 : 1);
  const y = useSharedValue(
    comesWithScreen && !reduced ? motion.offset.arrive : 0,
  );
  const played = useRef(comesWithScreen ? null : run);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per arrival
  useLayoutEffect(() => {
    if (played.current === run) return;
    // Already on screen: back to the start first.
    if (played.current !== null) {
      opacity.value = 0;
      if (!reduced) y.value = motion.offset.arrive;
    }
    played.current = run;
    if (reduced) {
      opacity.value = withTiming(1, TOGETHER);
      return;
    }
    const after = arrivalDelay(index);
    opacity.value = withDelay(after, withSpring(1, FADE));
    y.value = withDelay(after, withSpring(0, RISE));
  }, [run]);
  const arriving = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: y.value }],
  }));
  return <Animated.View style={[style, arriving]}>{children}</Animated.View>;
}
