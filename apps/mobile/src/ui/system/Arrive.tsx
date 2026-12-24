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
// Another tab chosen, the rows go back to their start once out of sight, so
// that coming back has nothing to undo on screen; coming back with no arrival
// puts them at their place at once.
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
import { type StyleProp, View, type ViewStyle } from "react-native";
import Animated, {
  type SharedValue,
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
/** From the eighth row on, all arrive at once, on one motion. */
const TAIL = motion.stagger.cap - 1;
/**
 * From here on a row is below any phone's screen: a plain view, always at its
 * place. An animated style per row costs seconds on a month of 200 operations
 * (`StateLayer` says why).
 */
const BELOW = 24;

/**
 * The tabs' own fade, 150 ms, has ended: twice that, as it starts late when
 * the new tab is long to draw.
 */
const HIDDEN_MS = 2 * motion.web.exit.duration;

/** What a row, or the tail's rows together, does. */
type Rise = {
  opacity: SharedValue<number>;
  y: SharedValue<number>;
  /** Arrives, from its start. */
  play: () => void;
  /** Out of sight: waits at its start. */
  hold: () => void;
  /** Nothing arrives: at its place at once. */
  rest: () => void;
};

/** `waits`: at its start as it mounts, not at its place. */
function useRise(index: number, waits: boolean): Rise {
  const reduced = useReducedMotion();
  const still = useRef(reduced);
  still.current = reduced;
  const opacity = useSharedValue(waits ? 0 : 1);
  const y = useSharedValue(waits && !reduced ? motion.offset.arrive : 0);
  const at = useRef({ start: waits, low: waits && !reduced });
  return useMemo(() => {
    const put = (start: boolean) => {
      const low = start && !still.current;
      opacity.value = start ? 0 : 1;
      if (at.current.low !== low) y.value = low ? motion.offset.arrive : 0;
      at.current = { start, low };
    };
    return {
      opacity,
      y,
      play: () => {
        // Already on screen, or reduced since: back to the start first.
        if (!at.current.start || (still.current && at.current.low)) put(true);
        at.current = { start: false, low: false };
        if (still.current) {
          opacity.value = withTiming(1, TOGETHER);
          return;
        }
        const after = arrivalDelay(index);
        opacity.value = withDelay(after, withSpring(1, FADE));
        y.value = withDelay(after, withSpring(0, RISE));
      },
      hold: () => {
        if (!at.current.start) put(true);
      },
      rest: () => {
        if (at.current.start) put(false);
      },
    };
  }, [index, opacity, y]);
}

type Tail = Rise & {
  /** A row of the tail has mounted for this arrival: it plays, once. */
  arrive: (run: number) => void;
  /** The arrival after which it was last held: that one's late rows, at
   *  their place until then, follow it too. */
  heldAfter: SharedValue<number>;
};

type Run = {
  /** The arrival playing, or the last one played. */
  run: number;
  /** The last one whose rows have all mounted. */
  mounted: RefObject<number>;
  /** The arrival after which the rows wait out of sight; null when not. */
  held: RefObject<number | null>;
  /** The rows with a motion of their own. */
  rows: Set<Rise>;
  /** What the rows from the eighth on share. */
  tail: Tail;
};
const RunContext = createContext<Run | null>(null);

function useTail(): Tail {
  const rise = useRise(TAIL, true);
  const heldAfter = useSharedValue(-1);
  const played = useRef(0);
  return useMemo(
    () => ({
      ...rise,
      heldAfter,
      arrive: (run) => {
        if (played.current === run) return;
        played.current = run;
        rise.play();
      },
    }),
    [rise, heldAfter],
  );
}

/** Whether another tab has taken the screen's place, its fade ended. */
function useHidden(chosen: boolean): boolean {
  const [hidden, setHidden] = useState(false);
  if (chosen && hidden) setHidden(false);
  useEffect(() => {
    if (chosen) return;
    const timer = setTimeout(() => setHidden(true), HIDDEN_MS);
    return () => clearTimeout(timer);
  }, [chosen]);
  return hidden && !chosen;
}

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
  const hidden = useHidden(chosen);
  const [state, setState] = useState(NOT_SHOWN);
  const next = arrivalAfter(state, {
    ready,
    focused,
    chosen,
    back: back(),
    hidden,
  });
  if (next !== state) setState(next);
  const { run, held: holds } = state;
  const mounted = useRef(0);
  // After the rows' own effects: from now on a new row is a later one.
  useEffect(() => {
    mounted.current = run;
  }, [run]);
  const held = useRef<number | null>(null);
  const [rows] = useState(() => new Set<Rise>());
  const tail = useTail();
  // After the rows' own too: one that arrives has left its start already. The
  // rows aren't drawn again for it, a month can hold hundreds.
  useLayoutEffect(() => {
    const after = held.current;
    if ((after !== null) === holds) return;
    held.current = holds ? run : null;
    if (holds) {
      for (const rise of rows) rise.hold();
      tail.hold();
      tail.heldAfter.value = run;
      return;
    }
    for (const rise of rows) rise.rest();
    if (after === run) tail.rest();
  }, [holds, rows, tail, run]);
  const value = useMemo(
    () => ({ run, mounted, held, rows, tail }),
    [run, rows, tail],
  );
  return <RunContext value={value}>{children}</RunContext>;
}

type ArriveProps = {
  /** Its place on the screen, 0 at the top. */
  index: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * A month can hold hundreds of rows, nearly all below the screen: those from
 * the eighth on follow one motion, `Arrival`'s, and those far below have none
 * (a tab chosen again where it was scrolled to shows them at their place).
 * Which kind a row is stays as it mounted, or a row added above would mount
 * it again.
 */
export function Arrive(props: ArriveProps) {
  const arrival = use(RunContext);
  const [{ still, shares }] = useState(() => ({
    still: props.index >= BELOW,
    shares: props.index >= TAIL,
  }));
  // Outside an `Arrival`, a plain row too.
  if (!arrival || still)
    return <View style={props.style}>{props.children}</View>;
  const Row = shares ? TailRow : OwnRow;
  return <Row {...props} arrival={arrival} />;
}

type RowProps = ArriveProps & { arrival: Run };

function TailRow({ arrival, style, children }: RowProps) {
  const { run, mounted, tail } = arrival;
  // A later row is at its place, even while the others still rise.
  const [late] = useState(() => (run === mounted.current ? run : null));
  const comes = run !== late;
  const { opacity, y, heldAfter, arrive } = tail;
  useLayoutEffect(() => {
    if (comes) arrive(run);
  }, [comes, arrive, run]);
  const arriving = useAnimatedStyle(() => {
    const follows = comes || heldAfter.value === late;
    return {
      opacity: follows ? opacity.value : 1,
      transform: [{ translateY: follows ? y.value : 0 }],
    };
  });
  return <Animated.View style={[style, arriving]}>{children}</Animated.View>;
}

function OwnRow({ arrival, index, style, children }: RowProps) {
  const { run, mounted, held, rows } = arrival;
  const [comesWithScreen] = useState(() => run !== mounted.current);
  const [waits] = useState(() => comesWithScreen || held.current !== null);
  const rise = useRise(index, waits);
  const { opacity, y } = rise;
  const played = useRef(comesWithScreen ? null : run);
  useLayoutEffect(() => {
    rows.add(rise);
    return () => void rows.delete(rise);
  }, [rows, rise]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per arrival
  useLayoutEffect(() => {
    if (played.current === run) return;
    played.current = run;
    rise.play();
  }, [run]);
  const arriving = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: y.value }],
  }));
  return <Animated.View style={[style, arriving]}>{children}</Animated.View>;
}
