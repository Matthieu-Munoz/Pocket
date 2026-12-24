// Test only: Reanimated and React Native as recorders, to read what a motion
// helper plays without a device. A shared value takes its animation's end at
// once; every write is kept in `moves`, in order, with how it was asked to
// go. No layout runs either: `layOut` gives a view its size.
//
//   vi.mock("react-native", () => import("@/test/motion-host").then((m) => m.reactNative));
//   vi.mock("react-native-reanimated", () => import("@/test/motion-host").then((m) => m.reanimated));
import { createContext, type ReactNode, useContext, useRef } from "react";
import { live } from "./live-render";
import { flatten, reactNative as host, type Style, View } from "./native-host";

type Props = Record<string, unknown> & { children?: ReactNode };

/** Inside a view on its way out: no touch, not in TalkBack. */
const Leaving = createContext(false);

/** Every element drawn since `reset`, as given, and whether it is leaving. */
export const drawn: { type: string; props: Props; leaving: boolean }[] = [];
const recorded = (type: string) => (props: Props) => {
  const leaving =
    useContext(Leaving) ||
    (props.pointerEvents === "none" &&
      props.importantForAccessibility === "no-hide-descendants");
  drawn.push({ type, props, leaving });
  return <Leaving value={leaving}>{View(props)}</Leaving>;
};

const texts: { words: string; leaving: boolean }[] = [];
/** The words drawn since `reset`. */
export const shownTexts = () => texts.map((t) => t.words);
/** The words drawn since `reset` in what is on its way out. */
export const leavingTexts = () =>
  texts.filter((t) => t.leaving).map((t) => t.words);

type Animation = {
  how: "spring" | "timing";
  to: number;
  config: Record<string, unknown>;
  after: number;
};
export type Move = Omit<Animation, "how"> & { how: Animation["how"] | "set" };

/** Every write to a shared value since `reset`. */
export const moves: Move[] = [];
/** Whether the phone removes animations. */
export const phone = { reduced: false };

export function reset() {
  drawn.length = 0;
  texts.length = 0;
  moves.length = 0;
  phone.reduced = false;
  asked.styles = 0;
}

const animation =
  (how: Animation["how"]) =>
  (to: number, config: Record<string, unknown> = {}): Animation => ({
    how,
    to,
    // Read now: a config's curve and reduceMotion are getters.
    config: { ...config },
    after: 0,
  });

function sharedValue(initial: number | null) {
  let current = initial;
  return {
    get value(): number | null {
      return current;
    },
    get: () => current,
    set value(next: number | Animation | null) {
      // No number (a height that is the content's own): no move either.
      if (next === null) {
        current = null;
        return;
      }
      const move: Move =
        typeof next === "number"
          ? { how: "set", to: next, config: {}, after: 0 }
          : next;
      moves.push(move);
      current = move.to;
    },
  };
}

/** How many times an animated style was asked for since `reset`: each is one
 *  more thing Reanimated follows, attached to a view or not. */
export const asked = { styles: 0 };
const driving = new WeakSet<object>();
/** Whether a drawn view has an animated style: Reanimated then writes it
 *  again at each icon drawn, for every such view of the screen. */
export const isDriven = (props: Props): boolean =>
  [props.style]
    .flat(Number.POSITIVE_INFINITY)
    .some((s) => typeof s === "object" && s !== null && driving.has(s));

export const reanimated = {
  default: { View: recorded("Animated.View"), Text: host.Text },
  Easing: {
    bezier: (...points: number[]) => ({ bezier: points }),
    linear: "linear",
  },
  cancelAnimation: () => {},
  withRepeat: (a: Animation, times: number): Animation => ({
    ...a,
    config: { ...a.config, times },
  }),
  ReduceMotion: { Never: "never" },
  useReducedMotion: () => phone.reduced,
  useSharedValue: (initial: number) => {
    const ref = useRef<ReturnType<typeof sharedValue> | null>(null);
    ref.current ??= sharedValue(initial);
    return ref.current;
  },
  useAnimatedStyle: (style: () => object) => {
    asked.styles += 1;
    const now = style();
    driving.add(now);
    return now;
  },
  withSpring: animation("spring"),
  withTiming: animation("timing"),
  withDelay: (after: number, a: Animation): Animation => ({ ...a, after }),
};

export const reactNative = {
  ...host,
  View: recorded("View"),
  Text: function RecordedText(props: Props) {
    texts.push({ words: String(props.children), leaving: useContext(Leaving) });
    return (host.Text as (p: Props) => ReactNode)(props);
  },
  AccessibilityInfo: {
    ...host.AccessibilityInfo,
    isReduceMotionEnabled: () => Promise.resolve(phone.reduced),
    addEventListener: () => ({ remove() {} }),
  },
};

/** The latest drawing of the view `match` finds, its style flattened. */
export function lastDrawn(
  match: (props: Props, type: string) => boolean,
): Props & { style: Style } {
  const found = drawn.findLast((d) => match(d.props, d.type));
  if (!found) throw new Error("not drawn");
  return { ...found.props, style: flatten(found.props.style) };
}

/** The last `Animated.View` drawn. */
export const animatedView = () =>
  lastDrawn((_, type) => type === "Animated.View");

/** The last plain view that listens is laid out this tall. */
export async function layOut(height: number, width?: number) {
  const { onLayout } = lastDrawn(
    (p, type) => type === "View" && typeof p.onLayout === "function",
  );
  await live(() =>
    (onLayout as (e: unknown) => void)({
      nativeEvent: { layout: { height, width } },
    }),
  );
}

/** The moves since the last call, as `[how, to]` (`[how, to, after]` when delayed). */
export function played(): (string | number)[][] {
  return moves
    .splice(0)
    .map((m) => (m.after ? [m.how, m.to, m.after] : [m.how, m.to]));
}
