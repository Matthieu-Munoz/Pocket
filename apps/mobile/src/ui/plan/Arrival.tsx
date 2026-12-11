// Screen arrival on Plan (06-motion-haptics § Screen arrival): on first load
// and on each return to the tab, the content rises `offset-arrive` and fades
// in, rows `stagger-list` apart (capped at the eighth), on
// `standard.spatial.default` with an `effects.default` fade. Never on a
// refresh, a month change (the shared axis replaces it) or a group opening.
// Reduced motion: the whole content fades in once (`ArrivalFade`), rows
// don't move.
//
// A pass is "active" for the commit that starts it: rows mounted or already
// on screen then play; rows mounted later (a month change, a group opened)
// don't.
import { motion } from "@pocket/tokens";
import { useFocusEffect } from "expo-router";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";
import { springFor } from "../motion";
import { arrivalDelay } from "./choreography";

type Pass = { id: number; active: boolean };

const ArrivalContext = createContext<Pass>({ id: 0, active: false });

const RISE = springFor(motion.standard.spatialDefault);
const FADE = springFor(motion.expressive.effectsDefault);
/** The reduced form is itself a fade: it runs whatever the system setting. */
const REDUCED_FADE = { ...FADE, reduceMotion: ReduceMotion.Never };

/**
 * Starts a pass when the content first mounts and each time the tab comes
 * back into focus; a data refresh doesn't start one.
 */
export function ArrivalScope({
  children,
  style,
  first = true,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** False: the first mount doesn't arrive (a view switch's slide plays alone); later returns do. */
  first?: boolean;
}) {
  const reduced = useReducedMotion();
  // The first pass starts with the first render, so nothing shows before it.
  const [pass, setPass] = useState<Pass>({ id: 1, active: first });
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focused.current) setPass((p) => ({ id: p.id + 1, active: true }));
      focused.current = true;
    }, []),
  );
  // After the commit that started it, later mounts aren't part of the pass.
  useEffect(() => {
    if (pass.active) setPass({ id: pass.id, active: false });
  }, [pass]);

  const opacity = useSharedValue(reduced && pass.active ? 0 : 1);
  useEffect(() => {
    if (!reduced || !pass.active) return;
    opacity.value = 0;
    opacity.value = withSpring(1, REDUCED_FADE);
  }, [reduced, pass, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <ArrivalContext.Provider value={reduced ? { id: 0, active: false } : pass}>
      <Animated.View style={[style, fade]}>{children}</Animated.View>
    </ArrivalContext.Provider>
  );
}

/** One arriving item (the switcher, the figures, a header, a row), `index` from the top. */
export function Arrive({
  index,
  children,
}: {
  index: number;
  children: ReactNode;
}) {
  const pass = useContext(ArrivalContext);
  const offset = useSharedValue(pass.active ? motion.offset.arrive : 0);
  const opacity = useSharedValue(pass.active ? 0 : 1);
  useEffect(() => {
    if (!pass.active) return;
    const delay = arrivalDelay(index);
    offset.value = motion.offset.arrive;
    opacity.value = 0;
    offset.value = withDelay(delay, withSpring(0, RISE));
    opacity.value = withDelay(delay, withSpring(1, FADE));
  }, [pass, index, offset, opacity]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: offset.value }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
