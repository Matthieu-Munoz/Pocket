// Where the snackbar is drawn (G-7): `space.2` above the focused screen's
// fixed bottom panel, and with it on the keyboard.
import { space } from "@pocket/tokens";
import type { ReactNode, Ref } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import type { SnackbarRequest } from "./model";

const keyboard = vi.hoisted(() => ({
  height: { value: 0 },
  progress: { value: 0 },
}));
const layer = vi.hoisted(() => ({
  style: [] as object[],
  pointerEvents: "" as string | undefined,
  touch: () => {},
}));
/** Compose's host: each `showSnackbar` call, and the way to answer it. */
const native = vi.hoisted(() => ({
  shown: [] as { message: string; answer: (result: string) => void }[],
}));
/**
 * The end of each fade out, called by hand. As the real one, a fade whose
 * value is set meanwhile is cancelled: told so once, and never done.
 */
const fades = vi.hoisted(() => [] as ((done: boolean) => void)[]);
const route = vi.hoisted(() => ({ path: "/add", segments: ["add"] }));
vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return {
    ...reactNative,
    AccessibilityInfo: {
      ...reactNative.AccessibilityInfo,
      isScreenReaderEnabled: () => Promise.resolve(false),
      getRecommendedTimeoutMillis: (ms: number) => Promise.resolve(ms),
    },
  };
});
vi.mock("react-native-reanimated", async () => {
  const { useState } = await import("react");
  return {
    // The snackbar's layer is the host's one animated view.
    default: {
      View: (p: {
        style: object[];
        pointerEvents?: string;
        onTouchStart: () => void;
        children: ReactNode;
      }) => {
        layer.style = p.style;
        layer.pointerEvents = p.pointerEvents;
        layer.touch = p.onTouchStart;
        return p.children;
      },
    },
    Easing: { bezier: () => null },
    ReduceMotion: { Never: "never" },
    runOnJS: (fn: unknown) => fn,
    useAnimatedStyle: (style: () => unknown) => style(),
    // The same object from render to render, as the real one.
    useSharedValue: (start: unknown) =>
      useState(() => {
        let now = start;
        let running: ((done: boolean) => void) | null = null;
        return {
          get value() {
            return now;
          },
          set value(next: unknown) {
            running?.(false);
            const fade = next as { to: unknown; end: typeof running } | null;
            const moves = typeof fade === "object" && fade !== null;
            now = moves ? fade.to : next;
            running = moves ? fade.end : null;
          },
        };
      })[0],
    withTiming: (to: unknown, _: unknown, ended: (done: boolean) => void) => {
      let over = false;
      const end = (done: boolean) => {
        if (over) return;
        over = true;
        ended(done);
      };
      fades.push(end);
      return { to, end };
    },
  };
});
vi.mock("react-native-keyboard-controller", () => ({
  useReanimatedKeyboardAnimation: () => keyboard,
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 24, left: 0, right: 0 }),
}));
vi.mock("expo-router", () => ({
  useIsFocused: () => true,
  usePathname: () => route.path,
  useSegments: () => route.segments,
}));
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { useImperativeHandle } = await import("react");
  return {
    SnackbarHost: (p: { ref: Ref<unknown> }) => {
      useImperativeHandle(p.ref, () => ({
        showSnackbar: ({ message }: { message: string }) =>
          new Promise((answer) => native.shown.push({ message, answer })),
      }));
      return null;
    },
    Snackbar: () => null,
  };
});
const content = vi.hoisted(() => ({ laidOut: (_: unknown) => {} }));
vi.mock("../PocketHost", () => ({
  PocketHost: (p: {
    onLayoutContent: (e: unknown) => void;
    children: ReactNode;
  }) => {
    content.laidOut = p.onLayoutContent;
    return p.children;
  },
}));
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SnackbarHost, TOUCH_LAG_MS, useSnackbar, useSnackbarHeight } =
  await import("./SnackbarHost");
const { snackbarPanels } = await import("./panel");

const { screenTransitions, TRANSITION_CAP_MS } = await import("./transition");
const { focusedTab } = await import("../../bars/chrome-store");
const { live } = await import("@/test/live-render");

/** The snackbar's distance from the screen's bottom edge. */
async function bottom(): Promise<number> {
  const root = await mount(<SnackbarHost>{null}</SnackbarHost>);
  const at = drawn();
  await root.unmount();
  return at;
}
function drawn(): number {
  const style = Object.assign({}, ...layer.style) as {
    bottom: number;
    transform: { translateY: number }[];
  };
  return style.bottom - (style.transform[0]?.translateY ?? 0);
}

let off = () => {};
afterEach(() => {
  off();
  off = () => {};
  keyboard.height.value = 0;
  keyboard.progress.value = 0;
  route.path = "/add";
  route.segments = ["add"];
  vi.useRealTimers();
});

// G-34: while a screen comes in, the dock is still drawn: the snackbar at the
// bottom inset had _Annuler_ on the Add button.
describe("a screen opening over the tabs", () => {
  const host = <SnackbarHost>{null}</SnackbarHost>;
  async function open(path: string, segments: string[]) {
    route.path = "/";
    route.segments = ["(tabs)"];
    focusedTab.set("index");
    const root = await mount(host);
    const dock = drawn();
    expect(dock).toBeGreaterThan(24 + space[2]);
    expect(layer.pointerEvents).toBe("box-none");
    route.path = path;
    route.segments = segments;
    await root.rerender(<SnackbarHost>{null}</SnackbarHost>);
    return { root, dock };
  }

  it("stays above the dock, _Annuler_ out of reach, until the screen is in", async () => {
    const { root, dock } = await open("/transaction/1", [
      "transaction",
      "[id]",
    ]);
    expect(drawn()).toBe(dock);
    expect(layer.pointerEvents).toBe("box-only");
    await live(() => screenTransitions.ended("transaction/[id]"));
    expect(drawn()).toBe(24 + space[2]);
    expect(layer.pointerEvents).toBe("box-none");
    await root.unmount();
  });

  it("goes above Add's keypad as soon as Add says its height", async () => {
    const { root, dock } = await open("/add", ["add"]);
    expect(drawn()).toBe(dock);
    await live(() => {
      off = snackbarPanels.add({ height: 368, rides: true, behind: 0 });
    });
    expect(drawn()).toBe(368 + space[2]);
    expect(layer.pointerEvents).toBe("box-only");
    await live(() => screenTransitions.ended("add"));
    expect(layer.pointerEvents).toBe("box-none");
    await root.unmount();
  });

  // The layer takes the tap: over Add's 7, 8 and 9 until Add said its height,
  // it lost the digit typed at once.
  it("is off Add's keypad from the first frame the next time", async () => {
    const { root } = await open("/add", ["add"]);
    await live(() => {
      off = snackbarPanels.add({ height: 368, rides: true, behind: 0 });
    });
    await live(() => screenTransitions.ended("add"));
    const go = (path: string, segments: string[]) => {
      route.path = path;
      route.segments = segments;
      return root.rerender(<SnackbarHost>{null}</SnackbarHost>);
    };
    off();
    await go("/", ["(tabs)"]);
    expect(drawn()).toBeLessThan(368);
    await go("/add", ["add"]);
    expect(drawn()).toBe(368 + space[2]);
    await root.unmount();
  });

  // The route changes before Add blurs: its keypad was taken for the
  // transaction's own panel, and lifted the snackbar at every later visit.
  it("never takes the panel of the screen it leaves for the new one's", async () => {
    const { root, dock } = await open("/transaction/1", [
      "transaction",
      "[id]",
    ]);
    const go = (path: string, segments: string[]) => {
      route.path = path;
      route.segments = segments;
      return root.rerender(<SnackbarHost>{null}</SnackbarHost>);
    };
    await live(() => screenTransitions.ended("transaction/[id]"));
    // Modifier, then back to the transaction: Add's panel goes a render late.
    await go("/add", ["add"]);
    await live(() => {
      off = snackbarPanels.add({ height: 368, rides: true, behind: 0 });
    });
    await live(() => screenTransitions.ended("add"));
    await go("/transaction/1", ["transaction", "[id]"]);
    expect(drawn()).toBe(368 + space[2]);
    await live(() => off());
    expect(drawn()).toBe(368 + space[2]);
    await live(() => screenTransitions.ended("transaction/[id]"));
    expect(drawn()).toBe(24 + space[2]);
    await go("/", ["(tabs)"]);
    expect(drawn()).toBe(dock);
    await go("/transaction/2", ["transaction", "[id]"]);
    expect(drawn()).toBe(dock);
    await live(() => screenTransitions.ended("transaction/[id]"));
    expect(drawn()).toBe(24 + space[2]);
    await root.unmount();
  });

  it("lets go by itself when no transition is ever reported", async () => {
    vi.useFakeTimers();
    const { root } = await open("/transaction/1", ["transaction", "[id]"]);
    await live(() => {
      vi.advanceTimersByTime(TRANSITION_CAP_MS);
    });
    expect(drawn()).toBe(24 + space[2]);
    expect(layer.pointerEvents).toBe("box-none");
    await root.unmount();
  });
});

// G-34: its height was in what every screen reads to show one, so showing,
// measuring and hiding it each rendered every mounted screen again.
const seen = {
  screens: 0,
  show: (_: SnackbarRequest) => {},
  heights: [] as number[],
};
function Screen() {
  seen.screens++;
  seen.show = useSnackbar().show;
  return null;
}
function Room() {
  seen.heights.push(useSnackbarHeight());
  return null;
}
// `pointerEvents` reaches the native view a frame or more late on a busy
// phone: on the emulator a tap sent as Add came in still undid the save.
describe("a tap on _Annuler_ as a screen comes in", () => {
  const tree = () => (
    <SnackbarHost>
      <Screen />
    </SnackbarHost>
  );
  async function saved() {
    route.path = "/";
    route.segments = ["(tabs)"];
    focusedTab.set("index");
    native.shown = [];
    const undo = vi.fn();
    const root = await mount(tree());
    await live(() =>
      seen.show({
        message: "Enregistrée",
        action: { label: "Annuler", onPress: undo },
      }),
    );
    expect(native.shown).toHaveLength(1);
    const open = () => {
      route.path = "/add";
      route.segments = ["add"];
      return root.rerender(tree());
    };
    /** Compose says _Annuler_ was pressed; `then` comes just after, as its touch may. */
    const answer = (then = () => {}) =>
      live(async () => {
        native.shown.at(-1)?.answer("actionPerformed");
        await new Promise((resolve) => setTimeout(resolve, 10));
        then();
        await new Promise((resolve) => setTimeout(resolve, TOUCH_LAG_MS));
      });
    return { root, undo, open, answer };
  }

  it("undoes nothing, and the snackbar is offered again", async () => {
    const { root, undo, open, answer } = await saved();
    await open();
    layer.touch();
    await live(() => screenTransitions.ended("add"));
    await answer();
    expect(undo).not.toHaveBeenCalled();
    expect(native.shown.map((s) => s.message)).toEqual([
      "Enregistrée",
      "Enregistrée",
    ]);
    layer.touch();
    await answer();
    expect(undo).toHaveBeenCalledTimes(1);
    await root.unmount();
  });

  // On the emulator the press reached JS 9 ms before its own touch did.
  it("is told by its touch when that comes after the press", async () => {
    const { root, undo, open, answer } = await saved();
    await open();
    await answer(() => layer.touch());
    expect(undo).not.toHaveBeenCalled();
    expect(native.shown).toHaveLength(2);
    await live(() => screenTransitions.ended("add"));
    await answer(() => layer.touch());
    expect(undo).toHaveBeenCalledTimes(1);
    await root.unmount();
  });

  // JS blocked between the touch and its press: the touch counted as too old.
  it("undoes nothing however late the press is handled", async () => {
    const { root, undo, open, answer } = await saved();
    await open();
    layer.touch();
    await live(() => screenTransitions.ended("add"));
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 60_000);
    await answer();
    expect(undo).not.toHaveBeenCalled();
    // A press without a touch, as TalkBack's, goes through the next time.
    await answer();
    expect(undo).toHaveBeenCalledTimes(1);
    clock.mockRestore();
    await root.unmount();
  });

  it("undoes when it began before the screen did", async () => {
    const { root, undo, open, answer } = await saved();
    layer.touch();
    await open();
    await answer();
    expect(undo).toHaveBeenCalledTimes(1);
    expect(native.shown).toHaveLength(1);
    await root.unmount();
  });
});

// AF29: a new one replaced the current one in a single frame.
describe("a snackbar asked for while another is up", () => {
  const messages = () => native.shown.map((s) => s.message);
  async function first() {
    native.shown = [];
    fades.length = 0;
    const undo = vi.fn();
    const root = await mount(
      <SnackbarHost>
        <Screen />
      </SnackbarHost>,
    );
    await live(() =>
      seen.show({
        message: "Première",
        action: { label: "Annuler", onPress: undo },
      }),
    );
    return { root, undo };
  }

  it("shows once the first has faded out, whose undo is never called", async () => {
    const { root, undo } = await first();
    expect(fades).toHaveLength(0);
    await live(() => seen.show({ message: "Deuxième" }));
    expect(messages()).toEqual(["Première"]);
    // A third one meanwhile takes the second's turn.
    await live(() => seen.show({ message: "Troisième" }));
    await live(() => fades.at(-1)?.(true));
    expect(messages()).toEqual(["Première", "Troisième"]);
    expect(undo).not.toHaveBeenCalled();
    await root.unmount();
  });

  it("an action pressed meanwhile still runs, and the next one shows", async () => {
    const { root, undo } = await first();
    await live(() => seen.show({ message: "Deuxième" }));
    await live(async () => {
      native.shown[0]?.answer("actionPerformed");
      await new Promise((resolve) => setTimeout(resolve, TOUCH_LAG_MS + 20));
    });
    expect(undo).toHaveBeenCalledTimes(1);
    expect(messages()).toEqual(["Première", "Deuxième"]);
    await root.unmount();
  });

  /** _Annuler_ pressed on the first one, `then` run by its action. */
  const pressed = (undo: ReturnType<typeof vi.fn>, then: () => void) =>
    live(async () => {
      undo.mockImplementation(then);
      native.shown[0]?.answer("actionPerformed");
      await new Promise((resolve) => setTimeout(resolve, TOUCH_LAG_MS + 20));
    });

  // An undo refused at once says so before the first one's dismissal has
  // rendered: it waited behind a fade that nothing would end.
  it("shows at once when the first is just being dismissed", async () => {
    const { root, undo } = await first();
    await pressed(undo, () =>
      queueMicrotask(() => seen.show({ message: "Refusée" })),
    );
    expect(messages()).toEqual(["Première", "Refusée"]);
    expect(layer.style.at(-1)).toMatchObject({ opacity: 1 });
    await root.unmount();
  });

  it("asked for by the action itself, shows too", async () => {
    const { root, undo } = await first();
    await pressed(undo, () => seen.show({ message: "Refusée" }));
    expect(messages()).toEqual(["Première", "Refusée"]);
    await root.unmount();
  });

  it("two as the first is being dismissed: the last one shows", async () => {
    const { root, undo } = await first();
    await live(() => seen.show({ message: "Deuxième" }));
    await pressed(undo, () =>
      queueMicrotask(() => seen.show({ message: "Troisième" })),
    );
    expect(messages().at(-1)).toBe("Troisième");
    // Nothing is left behind: the next one waits for this one's fade only.
    await live(() => seen.show({ message: "Quatrième" }));
    await live(() => fades.at(-1)?.(true));
    expect(messages().at(-1)).toBe("Quatrième");
    await root.unmount();
  });

  it("the first one's late end takes nothing from the next", async () => {
    const { root } = await first();
    // Its action pressed as it fades out: both end it, one after the other.
    await live(() => seen.show({ message: "Deuxième" }));
    await live(async () => {
      native.shown[0]?.answer("actionPerformed");
      await Promise.resolve();
      fades.at(-1)?.(true);
    });
    expect(messages()).toEqual(["Première", "Deuxième"]);
    await live(() => seen.show({ message: "Troisième" }));
    await live(
      () => new Promise((resolve) => setTimeout(resolve, TOUCH_LAG_MS + 20)),
    );
    expect(messages()).toEqual(["Première", "Deuxième"]);
    await live(() => fades.at(-1)?.(true));
    expect(messages()).toEqual(["Première", "Deuxième", "Troisième"]);
    await root.unmount();
  });
});

describe("a screen that shows a snackbar", () => {
  it("isn't rendered again by it; only who reads its height is", async () => {
    seen.screens = 0;
    const screen = <Screen />;
    const root = await mount(
      <SnackbarHost>
        {screen}
        <Room />
      </SnackbarHost>,
    );
    await live(() => seen.show({ message: "Enregistrée" }));
    await live(() => content.laidOut({ nativeEvent: { height: 48 } }));
    expect(seen.screens).toBe(1);
    expect(seen.heights.at(0)).toBe(0);
    expect(seen.heights.at(-1)).toBe(48 + space[2]);
    await root.unmount();
  });
});

describe("the snackbar's place", () => {
  it("above the inset with no panel, above the keypad with it", async () => {
    expect(await bottom()).toBe(24 + space[2]);
    off = snackbarPanels.add({ height: 368, rides: true, behind: 0 });
    expect(await bottom()).toBe(368 + space[2]);
  });

  it("above the save bar riding on the keyboard, above the keyboard alone", async () => {
    keyboard.height.value = -300;
    keyboard.progress.value = 1;
    expect(await bottom()).toBe(300 + space[2]);
    off = snackbarPanels.add({ height: 92, rides: true, behind: 24 });
    expect(await bottom()).toBe(300 + 92 - 24 + space[2]);
  });
});
