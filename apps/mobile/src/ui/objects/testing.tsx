// Test only: the modules a Pocket object draws with, as recorders. Imported
// by the parts' *.test.tsx only (through `vi.mock`).
import type { ReactNode } from "react";
import { reactNative as host, View } from "@/test/native-host";

type Props = Record<string, unknown> & { children?: ReactNode };

/** Every element drawn since `drawn.length = 0`, host or svg, as last given. */
export const drawn: { type: string; props: Props }[] = [];
const recorded =
  (type: string, Host: (props: Props) => ReactNode = View) =>
  (props: Props) => {
    drawn.push({ type, props });
    return Host(props);
  };

/** What went to TalkBack: announcements and focus moves. */
export const spokenOut: string[] = [];
export const focused: unknown[] = [];
/** Whether the phone removes animations. */
export const motionOff = { current: false };

export const reactNative = {
  ...host,
  View: recorded("View"),
  Text: recorded("Text", host.Text as never),
  ScrollView: recorded("ScrollView"),
  Pressable: recorded("Pressable", host.Pressable as never),
  BackHandler: { addEventListener: () => ({ remove() {} }) },
  AccessibilityInfo: {
    ...host.AccessibilityInfo,
    announceForAccessibility: (text: string) => spokenOut.push(text),
    sendAccessibilityEvent: (view: unknown, event: string) =>
      focused.push([view, event]),
  },
};

/** Where each timed move went. */
export const timed: unknown[] = [];

const shared = <T,>(value: T) => ({
  value,
  get() {
    return this.value;
  },
  set(next: T) {
    this.value = next;
  },
});
const builder: Record<string, () => unknown> = {};
for (const step of [
  "springify",
  "damping",
  "stiffness",
  "mass",
  "duration",
  "easing",
  "reduceMotion",
])
  builder[step] = () => builder;

export async function reanimated() {
  const { useRef } = await import("react");
  const settled = (to: unknown) => to;
  return {
    default: {
      View: recorded("Animated.View"),
      Text: host.Text,
      createAnimatedComponent: (c: unknown) => c,
    },
    useSharedValue: (value: unknown) => {
      const ref = useRef<ReturnType<typeof shared> | null>(null);
      ref.current ??= shared(value);
      return ref.current;
    },
    useAnimatedStyle: (style: () => unknown) => style(),
    cancelAnimation: () => {},
    useAnimatedProps: (props: () => unknown) => props(),
    interpolateColor: (at: number, from: number[], to: string[]) =>
      to[at >= (from.at(-1) ?? 1) ? to.length - 1 : 0],
    withSequence: (...to: unknown[]) => to.at(-1),
    withSpring: settled,
    withTiming: (to: unknown) => {
      timed.push(to);
      return to;
    },
    withDelay: (_: number, to: unknown) => to,
    Easing: { bezier: () => settled },
    FadeIn: builder,
    LinearTransition: builder,
    ReduceMotion: { Never: "never" },
  };
}

export const svg = {
  default: recorded("Svg"),
  Path: recorded("Path"),
  G: recorded("G"),
  Rect: recorded("Rect"),
  Line: recorded("Line"),
  Defs: recorded("Defs"),
  Pattern: recorded("Pattern"),
  LinearGradient: recorded("LinearGradient"),
  ClipPath: recorded("ClipPath"),
  Stop: recorded("Stop"),
};

/** The latest props of the drawn element `match` finds. */
export function last(match: (props: Props, type: string) => boolean): Props {
  const found = drawn.findLast((d) => match(d.props, d.type));
  if (!found) throw new Error("not drawn");
  return found.props;
}
export const named = (label: string | RegExp) =>
  last((p) => {
    const given = p.accessibilityLabel;
    if (typeof given !== "string") return false;
    return typeof label === "string" ? given === label : label.test(given);
  });
export const press = (props: Props) =>
  (props.onPress as (() => void) | undefined)?.();
/** Chooses `label` in TalkBack's menu of the element's own actions. */
export const choose = (props: Props, label: string) => {
  const actions = (props.accessibilityActions ?? []) as {
    name: string;
    label: string;
  }[];
  const found = actions.find((a) => a.label === label);
  if (!found) throw new Error(`no action ${label}`);
  (props.onAccessibilityAction as (e: unknown) => void)({
    nativeEvent: { actionName: found.name },
  });
};
