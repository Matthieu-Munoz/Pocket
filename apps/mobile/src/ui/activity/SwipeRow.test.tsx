// The swipe's panel (patterns § Deleting; owner round 2, item 9): Activity's
// delete keeps `delete` on `surfaceContainerHighest`; a pending transfer's
// _Ignorer_ is neutral, `do_not_disturb_on` and its label in `onSurface` on
// `surfaceContainerHigh`, never red. Same gesture, threshold and haptics.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, Text } from "@/test/native-host";
import { themeFor } from "../theme-map";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    Easing: { bezier: () => () => 0 },
    useAnimatedReaction: () => {},
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSequence: (...v: unknown[]) => v[0],
    withSpring: (v: unknown) => v,
    withTiming: (v: unknown) => v,
  };
});
vi.mock("react-native-worklets", () => ({ scheduleOnRN: () => {} }));
/** The swipeable's props, and its panel drawn beside its row. */
const swipeable = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
vi.mock("react-native-gesture-handler/ReanimatedSwipeable", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: (props: {
      children: unknown;
      renderRightActions: (p: unknown, t: { value: number }) => unknown;
    }) => {
      swipeable.props = props;
      return (
        <View>
          {props.renderRightActions({ value: 0 }, { value: 0 }) as never}
          {props.children as never}
        </View>
      );
    },
  };
});
const icons = vi.hoisted(() => ({
  drawn: [] as { name: string; color: string }[],
}));
vi.mock("../system/Icon", () => ({
  Icon: (p: { name: string; color: string }) => {
    icons.drawn.push(p);
    return null;
  },
}));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./TransactionRow", () => ({ TransactionRow: () => null }));

const { SwipeAction } = await import("./SwipeRow");
const { colors } = themeFor("light");

beforeEach(() => {
  icons.drawn = [];
});

/** The panel: the one view with a fill. */
function panelOf(tree: ReturnType<typeof render>) {
  const filled = tree.nodes.filter((n) => n.style.backgroundColor);
  if (filled.length !== 1 || !filled[0]) throw new Error("no single panel");
  return filled[0];
}

describe("SwipeAction's panel", () => {
  it("Activity's delete: `delete` in onSurfaceVariant on surfaceContainerHighest, no words", () => {
    const tree = render(
      <SwipeAction onAction={() => {}}>{() => <Text>row</Text>}</SwipeAction>,
    );
    expect(panelOf(tree).style.backgroundColor).toBe(
      colors.surfaceContainerHighest,
    );
    expect(icons.drawn).toEqual([
      { name: "delete", color: colors.onSurfaceVariant },
    ]);
    expect(
      tree.nodes.filter((n) => n.type === "Text").map((n) => n.text),
    ).toEqual(["row"]);
  });

  it("neutral: its icon and label in onSurface on surfaceContainerHigh", () => {
    const tree = render(
      <SwipeAction
        onAction={() => {}}
        panel={{ tone: "neutral", icon: "do_not_disturb_on", label: "Ignorer" }}
      >
        {() => <Text>row</Text>}
      </SwipeAction>,
    );
    expect(panelOf(tree).style.backgroundColor).toBe(
      colors.surfaceContainerHigh,
    );
    expect(icons.drawn).toEqual([
      { name: "do_not_disturb_on", color: colors.onSurface },
    ]);
    expect(tree.text("Ignorer").style.color).toBe(colors.onSurface);
  });
});

describe("SwipeAction's panel and TalkBack (MP-P3)", () => {
  it("is hidden from TalkBack: the row's own custom action says it once", () => {
    const tree = render(
      <SwipeAction
        onAction={() => {}}
        panel={{ tone: "neutral", icon: "do_not_disturb_on", label: "Ignorer" }}
      >
        {() => <Text>row</Text>}
      </SwipeAction>,
    );
    const panel = panelOf(tree);
    expect(panel.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(panel.props.accessibilityElementsHidden).toBe(true);
  });
});

describe("SwipeAction's gesture", () => {
  it("gives the row `remove`, which runs the action (at once under reduced motion)", () => {
    const onAction = vi.fn();
    let remove: (() => void) | null = null;
    render(
      <SwipeAction onAction={onAction}>
        {(r) => {
          remove = r;
          return <Text>row</Text>;
        }}
      </SwipeAction>,
    );
    expect(remove).toBeTypeOf("function");
    // The swipe past the threshold calls the same remove.
    expect(swipeable.props.onSwipeableWillOpen).toBe(remove);
  });

  it("is off while `enabled` is false (offline)", () => {
    render(
      <SwipeAction onAction={() => {}} enabled={false}>
        {() => <Text>row</Text>}
      </SwipeAction>,
    );
    expect(swipeable.props.enabled).toBe(false);
  });
});
