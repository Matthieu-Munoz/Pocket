// Activity's swipe deletes a transaction. The row owns the TalkBack action.
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vitest";
import { live, mount } from "@/test/live-render";
import { render, Text } from "@/test/native-host";
import { themeFor } from "../theme-map";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
/** The animated views' `onLayout`, in render order. */
const hosts = vi.hoisted(() => ({
  layout: [] as ((e: object) => void)[],
  /** The panel: the one animated view with a fill. */
  panel: null as null | Record<string, unknown>,
}));
/** Every animated style, read again whenever a test asks. */
const styles = vi.hoisted(() => ({
  all: [] as (() => {
    transform?: { translateX?: number; scale?: number }[];
  })[],
}));
vi.mock("react-native-reanimated", async () => {
  const { flatten, View } = await import("@/test/native-host");
  const { useState } = await import("react");
  return {
    default: {
      View: (props: { onLayout?: (e: object) => void; style?: unknown }) => {
        if (props.onLayout) hosts.layout.push(props.onLayout);
        const style = flatten(props.style as never);
        if (style.backgroundColor) hosts.panel = { ...props, style };
        return View(props);
      },
    },
    Easing: { bezier: () => () => 0 },
    ReduceMotion: { Never: "never" },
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
vi.mock("./OperationMenu", () => ({ OperationMenu: () => null }));
vi.mock("./TransactionRow", () => ({ TransactionRow: () => null }));

const { SwipeAction } = await import("./SwipeRow");
const { colors } = themeFor("light");

beforeEach(() => {
  icons.drawn = [];
  styles.all = [];
  hosts.layout = [];
  hosts.panel = null;
});

describe("SwipeAction's panel", () => {
  it("comes under the row it takes, on surfaceContainerHighest, no words", async () => {
    const tree = render(
      <SwipeAction onAction={() => {}}>{() => <Text>row</Text>}</SwipeAction>,
    );
    expect(
      tree.nodes.filter((n) => n.type === "Text").map((n) => n.text),
    ).toEqual(["row"]);
    expect(hosts.panel).toBeNull();
    const root = await swiped(() => {});
    await live(() => move(-20));
    expect(hosts.panel?.style).toMatchObject({
      backgroundColor: colors.surfaceContainerHighest,
    });
    await root.unmount();
  });

  // Hidden behind each row of a long list, an icon and its style cost the
  // screen as much as the row's own (system/StateLayer).
  it("has its icon, `delete` in onSurfaceVariant, once the row takes the finger", async () => {
    const root = await swiped(() => {});
    expect(icons.drawn).toEqual([]);
    await live(() => move(-10));
    expect(icons.drawn).toEqual([]);
    await live(() => move(-20));
    expect(icons.drawn[0]).toEqual({
      name: "delete",
      color: colors.onSurfaceVariant,
    });
    await root.unmount();
  });

  it("the row is drawn once, not again when its width is known", async () => {
    const draws = vi.fn(() => null);
    const root = await mount(
      <SwipeAction onAction={() => {}}>{draws}</SwipeAction>,
    );
    await live(() =>
      hosts.layout.at(-1)?.({
        nativeEvent: { layout: { width: WIDTH, height: 72 } },
      }),
    );
    expect(draws).toHaveBeenCalledOnce();
    await root.unmount();
  });

  it("accepts no alternate transfer panel on the deletion gesture", () => {
    expectTypeOf<Parameters<typeof SwipeAction>[0]>().not.toHaveProperty(
      "panel",
    );
  });
});

describe("SwipeAction's panel and TalkBack (MP-P3)", () => {
  it("keeps the delete glyph hidden so only the row supplies the action", async () => {
    const root = await swiped(() => {});
    await live(() => move(-20));
    expect(hosts.panel).toMatchObject({
      importantForAccessibility: "no-hide-descendants",
      accessibilityElementsHidden: true,
    });
    await root.unmount();
  });
});

const WIDTH = 400;
const shade = (style: object) => (style as { opacity?: number }).opacity;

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

/** The row's exit, then the action's timer. */
const EXIT_MS = 150;
const exited = () => live(() => vi.advanceTimersByTime(EXIT_MS));

describe("SwipeAction's gesture", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("restores the same row and re-enables actions if the local write fails", async () => {
    let refused: (() => void) | undefined;
    const row = await swiped((restore) => {
      refused = restore;
    });
    try {
      await live(() => move(-220));
      await live(release);
      expect(gesture.pan.enabled).toBe(false);
      await exited();
      await live(() => refused?.());
      expect(gesture.pan.enabled).toBe(true);
      expect(offset()).toBe(0);
    } finally {
      await row.unmount();
    }
  });
  it("fades the row for 150 ms under reduced motion, then runs its TalkBack action", async () => {
    const onAction = vi.fn();
    let remove: () => void = () => {
      throw new Error("Missing row action");
    };
    const row = await mount(
      <SwipeAction onAction={onAction}>
        {(r) => {
          remove = r;
          return <Text>row</Text>;
        }}
      </SwipeAction>,
    );
    try {
      await live(remove);
      // Its opacity goes; it keeps its height until it is gone.
      const exits = styles.all.map((style) => style() as { opacity?: number });
      expect(exits.findLast((s) => s.opacity !== undefined)?.opacity).toBe(0);
      vi.advanceTimersByTime(149);
      expect(onAction).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(onAction).toHaveBeenCalledOnce();
      expect(onAction).toHaveBeenCalledWith(expect.any(Function));
    } finally {
      await row.unmount();
    }
  });

  it("is off until the row is measured, and while `enabled` is false", async () => {
    render(<SwipeAction onAction={() => {}}>{() => null}</SwipeAction>);
    gesture.state = "possible";
    gesture.pan.onTouchesDown(touches([300, 500]));
    expect(gesture.state).toBe("failed");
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
    await live(() => move(-20));
    expect(gesture.state).toBe("active");
    move(-170);
    expect(offset()).toBe(-170);
    await live(release);
    await exited();
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(offset()).toBe(-WIDTH);
    await root.unmount();
  });

  it("draws the panel only once a swipe has begun: a list fading in shows none", async () => {
    const root = await swiped(vi.fn());
    const hidden = () =>
      styles.all.some((style) => "opacity" in style() && shade(style()) === 0);
    expect(hosts.panel).toBeNull();
    await live(() => move(-20));
    expect(hidden()).toBe(false);
    move(-120);
    await live(release);
    expect(offset()).toBe(0);
    expect(hidden()).toBe(true);
    await root.unmount();
  });

  it("past 40 %, back to 30 % and released, doesn't act", async () => {
    const onAction = vi.fn();
    const root = await swiped(onAction);
    await live(() => move(-20));
    move(-200);
    move(-120);
    await live(release);
    await exited();
    expect(onAction).not.toHaveBeenCalled();
    expect(offset()).toBe(0);
    await root.unmount();
  });

  it("released fast at 20 %, doesn't act", async () => {
    const onAction = vi.fn();
    const root = await swiped(onAction);
    await live(() => move(-80));
    await live(() => {
      gesture.pan.onDeactivate({
        canceled: false,
        velocityX: -9_000,
      } as { canceled: boolean });
      gesture.pan.onFinalize({ canceled: false });
    });
    await exited();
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
    await exited();
    expect(onAction).not.toHaveBeenCalled();
    await root.unmount();
  });

  it("cancels a claimed row when the move itself reports a second contact", async () => {
    const action = vi.fn();
    const root = await swiped(action);
    try {
      await live(() => move(-200));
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
    await live(() => move(-200));
    expect(offset()).toBe(-200);
    await live(() =>
      gesture.pan.onTouchesDown(touches([100, 500], [200, 500])),
    );
    expect(gesture.state).toBe("failed");
    expect(offset()).toBe(0);
    await exited();
    expect(onAction).not.toHaveBeenCalled();
    await root.unmount();
  });

  it("the list taking over puts the row back, and nothing acts", async () => {
    const onAction = vi.fn();
    const root = await swiped(onAction);
    await live(() => move(-200));
    await live(() => {
      gesture.pan.onDeactivate({ canceled: true });
      gesture.pan.onFinalize({ canceled: true });
    });
    expect(offset()).toBe(0);
    await exited();
    expect(onAction).not.toHaveBeenCalled();
    await root.unmount();
  });
});
