// The swipe's panel (patterns § Deleting; owner round 2, item 9): Activity's
// delete keeps `delete` on `surfaceContainerHighest`; a pending transfer's
// _Ignorer_ is neutral, `do_not_disturb_on` and its label in `onSurface` on
// `surfaceContainerHigh`, never red. Same gesture, threshold and haptics.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { render, Text } from "@/test/native-host";
import { themeFor } from "../theme-map";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
/** The animated views' `onLayout`, in render order. */
const hosts = vi.hoisted(() => ({ layout: [] as ((e: object) => void)[] }));
/** Every animated style, read again whenever a test asks. */
const styles = vi.hoisted(() => ({
  all: [] as (() => {
    transform?: { translateX?: number; scale?: number }[];
  })[],
}));
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  const { useState } = await import("react");
  return {
    default: {
      View: (props: { onLayout?: (e: object) => void }) => {
        if (props.onLayout) hosts.layout.push(props.onLayout);
        return View(props);
      },
    },
    Easing: { bezier: () => () => 0 },
    useAnimatedReaction: () => {},
    useAnimatedStyle: (style: () => object) => {
      styles.all.push(style);
      return {};
    },
    // Kept across renders, as the real one is.
    useSharedValue: (value: unknown) => useState(() => ({ value }))[0],
    withSequence: (...v: unknown[]) => v[0],
    withSpring: (v: unknown) => v,
    withTiming: (v: unknown) => v,
  };
});
vi.mock("react-native-worklets", () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) =>
    fn(...args),
}));
type Touches = {
  handlerTag: number;
  numberOfTouches: number;
  allTouches: { absoluteX: number; absoluteY: number }[];
};
type Pan = {
  enabled: boolean;
  manualActivation: boolean;
  onTouchesDown(e: Touches): void;
  onTouchesMove(e: Touches): void;
  onDeactivate(e: { canceled: boolean }): void;
  onFinalize(e: { canceled: boolean }): void;
};
const gesture = vi.hoisted(() => ({
  pan: null as unknown as Pan,
  state: "possible" as "possible" | "active" | "failed",
}));
vi.mock("react-native-gesture-handler", () => ({
  GestureDetector: ({ children }: { children: unknown }) => children,
  usePanGesture: (pan: Pan) => {
    gesture.pan = pan;
    return {};
  },
  GestureStateManager: {
    activate: () => {
      gesture.state = "active";
    },
    fail: () => {
      const was = gesture.state;
      gesture.state = "failed";
      if (was === "active") gesture.pan.onDeactivate({ canceled: true });
      gesture.pan.onFinalize({ canceled: true });
    },
  },
}));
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
  styles.all = [];
  hosts.layout = [];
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

const WIDTH = 400;

const touches = (...at: [number, number][]): Touches => ({
  handlerTag: 1,
  numberOfTouches: at.length,
  allTouches: at.map(([absoluteX, absoluteY]) => ({ absoluteX, absoluteY })),
});

/** Moves the finger to `dx`, `dy` from where it came down, unless the list has it. */
function move(dx: number, dy = 0) {
  if (gesture.state !== "failed")
    gesture.pan.onTouchesMove(touches([300 + dx, 500 + dy]));
}

function release() {
  if (gesture.state === "failed") return;
  if (gesture.state === "active") gesture.pan.onDeactivate({ canceled: false });
  gesture.pan.onFinalize({ canceled: gesture.state !== "active" });
}

/** The row's own offset. */
function offset(): number {
  for (const style of styles.all.toReversed())
    for (const t of style().transform ?? [])
      if (t.translateX !== undefined) return t.translateX;
  throw new Error("no row that moves");
}

/** A row 400 dp wide, with a finger down on it at 300, 500. */
async function swiped(onAction: (restore: () => void) => void, enabled = true) {
  const root = await mount(
    <SwipeAction onAction={onAction} enabled={enabled}>
      {() => null}
    </SwipeAction>,
  );
  const outer = hosts.layout.at(-1);
  await live(() =>
    outer?.({ nativeEvent: { layout: { width: WIDTH, height: 72 } } }),
  );
  gesture.state = "possible";
  gesture.pan.onTouchesDown(touches([300, 500]));
  return root;
}

describe("SwipeAction's gesture", () => {
  it("restores the same row and re-enables actions if the local write fails", async () => {
    let refused: (() => void) | undefined;
    const row = await swiped((restore) => {
      refused = restore;
    });
    try {
      move(-220);
      await live(release);
      expect(gesture.pan.enabled).toBe(false);
      await live(() => refused?.());
      expect(gesture.pan.enabled).toBe(true);
      expect(offset()).toBe(0);
    } finally {
      await row.unmount();
    }
  });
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
  });

  it("is off until the row is measured, and while `enabled` is false", async () => {
    render(<SwipeAction onAction={() => {}}>{() => null}</SwipeAction>);
    expect(gesture.pan.enabled).toBe(false);
    const on = await swiped(() => {});
    expect(gesture.pan.enabled).toBe(true);
    expect(gesture.pan.manualActivation).toBe(true);
    await on.unmount();
    const off = await swiped(() => {}, false);
    expect(gesture.pan.enabled).toBe(false);
    await off.unmount();
  });

  it("past 40 % and released there, acts once", async () => {
    const onAction = vi.fn();
    const root = await swiped(onAction);
    move(-20);
    expect(gesture.state).toBe("active");
    move(-170);
    expect(offset()).toBe(-170);
    await live(release);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(offset()).toBe(-WIDTH);
    await root.unmount();
  });

  it("past 40 %, back to 30 % and released, doesn't act", async () => {
    const onAction = vi.fn();
    const root = await swiped(onAction);
    move(-20);
    move(-200);
    move(-120);
    await live(release);
    expect(onAction).not.toHaveBeenCalled();
    expect(offset()).toBe(0);
    await root.unmount();
  });

  it("released fast at 20 %, doesn't act", async () => {
    const onAction = vi.fn();
    const root = await swiped(onAction);
    move(-80);
    await live(() => {
      gesture.pan.onDeactivate({
        canceled: false,
        velocityX: -9_000,
      } as { canceled: boolean });
      gesture.pan.onFinalize({ canceled: false });
    });
    expect(onAction).not.toHaveBeenCalled();
    expect(offset()).toBe(0);
    await root.unmount();
  });

  it("a diagonal one is the list's for good", async () => {
    const onAction = vi.fn();
    const root = await swiped(onAction);
    move(-10, -10);
    expect(gesture.state).toBe("failed");
    expect(offset()).toBe(0);
    expect(onAction).not.toHaveBeenCalled();
    await root.unmount();
  });

  it("cancels a claimed row when the move itself reports a second contact", async () => {
    const action = vi.fn();
    const root = await swiped(action);
    try {
      move(-200);
      await live(() =>
        gesture.pan.onTouchesMove(touches([90, 500], [120, 500])),
      );
      expect(gesture.state).toBe("failed");
      expect(offset()).toBe(0);
      release();
      expect(action).not.toHaveBeenCalled();
    } finally {
      await root.unmount();
    }
  });

  it("another finger puts the row back, and nothing acts", async () => {
    const onAction = vi.fn();
    const root = await swiped(onAction);
    move(-200);
    expect(offset()).toBe(-200);
    await live(() =>
      gesture.pan.onTouchesDown(touches([100, 500], [200, 500])),
    );
    expect(gesture.state).toBe("failed");
    expect(offset()).toBe(0);
    expect(onAction).not.toHaveBeenCalled();
    await root.unmount();
  });

  it("the list taking over puts the row back, and nothing acts", async () => {
    const onAction = vi.fn();
    const root = await swiped(onAction);
    move(-200);
    await live(() => {
      gesture.pan.onDeactivate({ canceled: true });
      gesture.pan.onFinalize({ canceled: true });
    });
    expect(offset()).toBe(0);
    expect(onAction).not.toHaveBeenCalled();
    await root.unmount();
  });
});
