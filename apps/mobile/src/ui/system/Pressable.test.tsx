// Nothing presses, buzzes or opens because a scroll began on it (owner round
// 4 § 2; 06-motion-haptics § Touch reactions). In a scroll container the press
// shows 100 ms after the finger comes down, or at release for a quicker tap,
// and a finger that moves more than 8 dp, or the list taking the touch, ends
// it. Anywhere else the press is immediate.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fingerOn } from "@/test/finger";
import { type Live, live, mount } from "@/test/live-render";

type Props = Record<string, unknown>;
const pressable = vi.hoisted(() => ({ last: {} as Record<string, unknown> }));
const layers = vi.hoisted(() => ({ drawn: [] as unknown[] }));
const glow = vi.hoisted(() => vi.fn((...steps: number[]) => steps.at(-1)));
const haptics = vi.hoisted(() => ({ played: [] as string[] }));

vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return {
    ...m.reactNative,
    View: (props: Props) => {
      layers.drawn.push(m.flatten(props.style).backgroundColor);
      return m.View(props);
    },
    Pressable: (props: Props) => {
      pressable.last = props;
      return m.Pressable(props);
    },
  };
});
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSequence: glow,
    withSpring: (value: unknown) => value,
  };
});
vi.mock("./haptics", () => ({
  haptic: (kind: string) => haptics.played.push(kind),
}));
vi.mock("./useReducedMotion", () => ({ useReducedMotion: () => false }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { PressBase } = await import("./PressBase");
const { ScrollPress } = await import("./Pressable");
const { withOpacity } = await import("../theme-map");
const LAYER = "#123456";

const onPress = vi.fn();
const onLongPress = vi.fn();
const finger = fingerOn(() => pressable.last);
let root: Live;

const button = () => (
  <PressBase
    variant="primary"
    onPress={onPress}
    onLongPress={onLongPress}
    stateLayer={LAYER}
  >
    {null}
  </PressBase>
);
const show = async (element: ReactNode) => {
  root = await mount(element);
};
const wait = (ms: number) => live(() => vi.advanceTimersByTime(ms));
/** Whether the last render drew the button pressed. */
const looksPressed = async () => {
  layers.drawn = [];
  await root.rerender(<ScrollPress>{button()}</ScrollPress>);
  return layers.drawn.includes(withOpacity(LAYER, 0.1));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  glow.mockClear();
  haptics.played = [];
  onPress.mockClear();
  onLongPress.mockClear();
});
afterEach(async () => {
  await root?.unmount();
  vi.useRealTimers();
});

describe("a button in a scroll container", () => {
  beforeEach(() => show(<ScrollPress>{button()}</ScrollPress>));

  it("looks pressed and buzzes 100 ms after the finger comes down", async () => {
    await live(finger.down);
    await wait(99);
    expect(haptics.played).toEqual([]);
    expect(await looksPressed()).toBe(false);
    await wait(1);
    expect(haptics.played).toEqual(["virtualKey"]);
    expect(await looksPressed()).toBe(true);
    await live(finger.up);
    expect(glow).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(haptics.played).toEqual(["virtualKey"]);
  });

  it("buzzes and acts at release for a quicker tap", async () => {
    await live(finger.down);
    await wait(40);
    expect(haptics.played).toEqual([]);
    await live(finger.up);
    expect(haptics.played).toEqual(["virtualKey"]);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["sideways", 9, 0],
    ["up", 0, -9],
    ["diagonally", 7, 7],
  ])("a finger that moves more than 8 dp %s does nothing", async (_n, x, y) => {
    await live(finger.down);
    await live(() => finger.move(x, y));
    await wait(1_000);
    // Coming back doesn't press again.
    await live(() => finger.move(0, 0));
    await wait(1_000);
    await live(finger.up);
    expect(haptics.played).toEqual([]);
    expect(glow).not.toHaveBeenCalled();
    expect(onPress).not.toHaveBeenCalled();
    expect(onLongPress).not.toHaveBeenCalled();
    expect(await looksPressed()).toBe(false);
  });

  it("a press held, then moved, rises back and does nothing", async () => {
    await live(finger.down);
    await wait(200);
    expect(await looksPressed()).toBe(true);
    await live(() => finger.move(0, 9));
    expect(await looksPressed()).toBe(false);
    await wait(1_000);
    await live(finger.up);
    expect(glow).not.toHaveBeenCalled();
    expect(onPress).not.toHaveBeenCalled();
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("still acts for a finger that trembles 8 dp", async () => {
    await live(finger.down);
    await live(() => finger.move(0, 8));
    await live(finger.up);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("the list that starts scrolling takes the press with it", async () => {
    await live(finger.down);
    await wait(50);
    await live(finger.takenByList);
    await wait(1_000);
    expect(haptics.played).toEqual([]);
    expect(onPress).not.toHaveBeenCalled();
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("a touch that stops a moving list opens nothing", async () => {
    await live(finger.down);
    await live(finger.takenByList);
    await wait(1_000);
    expect(haptics.played).toEqual([]);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("a still finger's long press fires at 500 ms, once, and no press", async () => {
    await live(finger.down);
    await wait(499);
    expect(onLongPress).not.toHaveBeenCalled();
    await wait(1);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    await live(finger.up);
    expect(onPress).not.toHaveBeenCalled();
  });

  it.each(["up", "takenByList"] as const)(
    "TalkBack's or a key's press acts after a scroll (%s)",
    async (end) => {
      await live(finger.down);
      await live(() => finger.move(0, -40));
      await live(finger[end]);
      // Pressability's onClick calls `onPress` with no touch before it.
      await live(() => (pressable.last.onPress as (e: object) => void)({}));
      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );
});

describe("a button outside one", () => {
  it("presses at once (the keypad, the dock, a footer)", async () => {
    await show(button());
    await live(finger.down);
    expect(haptics.played).toEqual(["virtualKey"]);
    await live(finger.up);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("a sheet's own footer too, when a list opened the sheet", async () => {
    await show(
      <ScrollPress>
        <ScrollPress on={false}>{button()}</ScrollPress>
      </ScrollPress>,
    );
    await live(finger.down);
    expect(haptics.played).toEqual(["virtualKey"]);
    await live(finger.up);
  });
});

describe("the app's pressables", () => {
  const src = path.join(import.meta.dirname, "..", "..");
  const files = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".tsx") && !/\.test\.tsx$|^test\//.test(f))
    .map((file) => ({
      file,
      text: readFileSync(path.join(src, file), "utf8"),
    }));
  const imported = (text: string) =>
    /import \{([^}]*)\} from "react-native";/.exec(text)?.[1] ?? "";

  it("are this one, so each knows when a scroll began on it", () => {
    const own = ["ui/system/Pressable.tsx"];
    const raw = files
      .filter((f) => /\bPressable\b/.test(imported(f.text)))
      .map((f) => f.file)
      .filter((f) => !own.includes(f));
    expect(raw).toEqual([]);
  });

  it("each scroll container says it is one", () => {
    const silent = files
      .filter((f) => !/^(dev|ui\/sync)\//.test(f.file))
      .filter((f) => /<(KeyboardAware)?ScrollView\b/.test(f.text))
      .filter((f) => !/<ScrollPress>/.test(f.text))
      .map((f) => f.file);
    expect(silent).toEqual([]);
  });
});
