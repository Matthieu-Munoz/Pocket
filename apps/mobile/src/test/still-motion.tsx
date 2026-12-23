// Test only: Reanimated with every move already at its end, for a component
// test that says nothing of motion. `setup.ts` gives it to every test file;
// a file's own `vi.mock("react-native-reanimated", …)` comes before it.
import { useRef } from "react";
import { Text, View } from "./native-host";

function shared<T>(value: T) {
  return {
    value,
    get() {
      return this.value;
    },
    set(next: T) {
      this.value = next;
    },
  };
}
const end = (to: unknown) => to;
const builder: Record<string, () => unknown> = {};
for (const step of [
  "springify",
  "damping",
  "stiffness",
  "mass",
  "duration",
  "delay",
  "easing",
  "reduceMotion",
])
  builder[step] = () => builder;

export const reanimated = {
  default: {
    View,
    Text,
    ScrollView: View,
    createAnimatedComponent: (component: unknown) => component,
  },
  Easing: { bezier: () => end, linear: end },
  ReduceMotion: { Never: "never" },
  LinearTransition: builder,
  FadeIn: builder,
  FadeOut: builder,
  cancelAnimation: () => {},
  interpolate: (at: number, from: number[], to: number[]) =>
    to[from.findLastIndex((f) => at >= f)] ?? to[0],
  interpolateColor: (at: number, from: number[], to: string[]) =>
    to[from.findLastIndex((f) => at >= f)] ?? to[0],
  runOnJS: (fn: unknown) => fn,
  useAnimatedProps: (props: () => unknown) => props(),
  useAnimatedReaction: () => {},
  useAnimatedStyle: (style: () => unknown) => style(),
  useReducedMotion: () => false,
  useSharedValue: (value: unknown) => {
    const ref = useRef<ReturnType<typeof shared> | null>(null);
    ref.current ??= shared(value);
    return ref.current;
  },
  withDelay: (_: number, to: unknown) => to,
  withRepeat: end,
  withSequence: (...to: unknown[]) => to.at(-1),
  withSpring: end,
  withTiming: end,
};
