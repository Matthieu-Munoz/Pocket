// What holding Add offers (home redesign P5; Revenu and Virement added 23
// December): a tap adds, a hold offers.
import { OBJECTS_COPY } from "@pocket/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, last, motionOff, named, press } from "../objects/testing";
import { holdOnAdd, pillAt } from "./add-button-hold";

const back = vi.hoisted(() => ({ press: null as null | (() => boolean) }));
vi.mock("react-native", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    ...reactNative,
    BackHandler: {
      addEventListener: (_: string, run: () => boolean) => {
        back.press = run;
        return {
          remove: () => {
            back.press = null;
          },
        };
      },
    },
  };
});
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("react-native-svg", () =>
  import("../objects/testing").then((m) => m.svg),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ bottom: 24 }),
}));
vi.mock("./Icon", () => ({ Icon: () => null }));
vi.mock("./Tooltip", () => ({
  usePlainTooltip: () => ({ show: () => {}, tooltip: null }),
}));
const haptics = vi.hoisted(() => [] as string[]);
vi.mock("./haptics", () => ({ haptic: (kind: string) => haptics.push(kind) }));
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));
vi.mock("../activity/routes", () => ({
  openAdd: () => added(),
  openAddAs: (type: string) => addedAs(type),
}));
vi.mock("../bars/BackToNowAccessory", () => ({
  BackToNowAccessory: () => null,
}));
vi.mock("../home/PurchaseSheet", () => ({ PurchaseHost: () => null }));
vi.mock("../bars/Dock", () => ({ Dock: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
const added = vi.fn();
const addedAs = vi.fn();

const { BottomChrome } = await import("../bars/BottomChrome");
const { testPurchase } = await import("./AddButtonSecond");
const { beforeSetup } = await import("../home/purchase");

const ADD = "Ajouter une dépense";
const chrome = (tab = "index") => (
  <BottomChrome
    {...({
      state: { index: 0, routes: [{ key: tab, name: tab }] },
      emitter: { emit: () => ({}) },
      navigateToTab: () => {},
    } as unknown as Parameters<typeof BottomChrome>[0])}
  />
);
const touch = (x = 0, y = 0, fingers = 1) => ({
  nativeEvent: { pageX: x, pageY: y, touches: Array(fingers).fill({}) },
});
/** The box around Add that follows the finger. */
const finger = (name: string, e: unknown = touch()) =>
  live(() =>
    (
      last(
        (p) =>
          p.onTouchStart !== undefined &&
          p.onTouchCancel !== undefined &&
          p.onPress === undefined,
      )[name] as (e: unknown) => void
    )(e),
  );
const tested = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  drawn.length = 0;
  haptics.length = 0;
  motionOff.current = true;
  added.mockClear();
  addedAs.mockClear();
  tested.mockClear();
  testPurchase.set(tested);
});
afterEach(() => {
  vi.useRealTimers();
  testPurchase.set(null);
});

it("before setup, Home has no Add; the other tabs keep it", async () => {
  beforeSetup.set(true);
  const named = () =>
    drawn.filter((d) => d.props.accessibilityLabel === ADD).length;
  const home = await mount(chrome());
  expect(named()).toBe(0);
  await home.unmount();
  const plan = await mount(chrome("plan"));
  expect(named()).toBeGreaterThan(0);
  await plan.unmount();
  beforeSetup.set(false);
});

describe("a finger on Add", () => {
  const pill = { x: 100, y: 0, width: 160, height: 52 };
  // Another pill over it, `space[2]` apart.
  const over = { x: 100, y: -60, width: 160, height: 52 };
  const events = () => ({
    show: vi.fn(),
    hide: vi.fn(),
    hot: vi.fn(),
    choose: vi.fn(),
    frames: () => [over, pill],
  });
  const at = (x: number, y: number) => ({ x, y });

  it("between two pills, takes the nearer middle", () => {
    expect(pillAt(at(150, -2), [over, pill])).toBe(1);
    expect(pillAt(at(150, -6), [over, pill])).toBe(0);
    expect(pillAt(at(150, 30), [over, pill])).toBe(1);
    expect(pillAt(at(20, 30), [over, pill])).toBeNull();
    expect(pillAt(at(150, 30), [null, null])).toBeNull();
  });

  it("offers after 380 ms, not before", () => {
    const on = events();
    const hold = holdOnAdd(on);
    hold.start(at(300, 100), 1);
    vi.advanceTimersByTime(379);
    expect(on.show).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(on.show).toHaveBeenCalledOnce();
    // Lifted in place: the pill waits for a tap.
    hold.end();
    expect(on.hide).not.toHaveBeenCalled();
    expect(on.choose).not.toHaveBeenCalled();
  });

  it("isn't a hold once it moved, or with a second finger", () => {
    for (const spoil of [
      (h: ReturnType<typeof holdOnAdd>) => h.move(at(300, 120), 1),
      (h: ReturnType<typeof holdOnAdd>) => h.start(at(300, 100), 2),
      (h: ReturnType<typeof holdOnAdd>) => h.cancel(),
    ]) {
      const on = events();
      const hold = holdOnAdd(on);
      hold.start(at(300, 100), 1);
      spoil(hold);
      vi.advanceTimersByTime(1000);
      expect(on.show).not.toHaveBeenCalled();
    }
  });

  it("slid onto the pill and lifted, chooses", () => {
    const on = events();
    const hold = holdOnAdd(on);
    hold.start(at(300, 100), 1);
    vi.advanceTimersByTime(380);
    hold.move(at(200, 20), 1);
    expect(on.hot).toHaveBeenLastCalledWith(1);
    hold.move(at(200, -30), 1);
    expect(on.hot).toHaveBeenLastCalledWith(0);
    hold.end();
    expect(on.choose).toHaveBeenCalledExactlyOnceWith(0);
  });

  it("slid away and lifted, puts it back", () => {
    const on = events();
    const hold = holdOnAdd(on);
    hold.start(at(300, 100), 1);
    vi.advanceTimersByTime(380);
    hold.move(at(20, 300), 1);
    hold.end();
    expect(on.hide).toHaveBeenCalledOnce();
    expect(on.choose).not.toHaveBeenCalled();
  });
});

describe("Add in the tabs", () => {
  const offer = async () => {
    await finger("onTouchStart");
    await live(() => vi.advanceTimersByTime(380));
  };

  it.each(["index", "activity", "plan", "accounts"])(
    "offers all three on %s",
    async (tab) => {
      const root = await mount(chrome(tab));
      await offer();
      for (const label of [
        OBJECTS_COPY.addIncome,
        OBJECTS_COPY.addTransfer,
        OBJECTS_COPY.test,
      ]) {
        expect(named(label).accessibilityRole).toBe("button");
      }
      await root.unmount();
    },
  );

  it("a tap still adds, at once", async () => {
    const root = await mount(chrome());
    await finger("onTouchStart");
    await live(() => press(named(ADD)));
    expect(added).toHaveBeenCalledOnce();
    await root.unmount();
  });

  it("held, it ticks once, and its release doesn't add", async () => {
    const root = await mount(chrome());
    await offer();
    await live(() => press(named(ADD)));
    await finger("onTouchEnd");
    expect(added).not.toHaveBeenCalled();
    expect(haptics).toEqual(["longPress"]);
    await live(() => press(named(OBJECTS_COPY.test)));
    expect(tested).toHaveBeenCalledOnce();
    await root.unmount();
  });

  it.each([
    [OBJECTS_COPY.addIncome, "income"],
    [OBJECTS_COPY.addTransfer, "transfer"],
  ])("%s opens Add on that type", async (label, type) => {
    const root = await mount(chrome());
    await offer();
    await live(() => press(named(label)));
    expect(addedAs).toHaveBeenCalledExactlyOnceWith(type);
    expect(added).not.toHaveBeenCalled();
    await root.unmount();
  });

  it("a tap elsewhere and Back put it away", async () => {
    const root = await mount(chrome());
    await offer();
    await live(() => press(last((p) => p.testID === "second-action-away")));
    expect(back.press).toBeNull();
    await offer();
    await live(() => expect(back.press?.()).toBe(true));
    expect(back.press).toBeNull();
    expect(tested).not.toHaveBeenCalled();
    await root.unmount();
  });

  it("TalkBack has them in Add's menu", async () => {
    const root = await mount(chrome());
    const add = named(ADD);
    expect(add.accessibilityActions).toEqual([
      { name: "add-income", label: OBJECTS_COPY.addIncome },
      { name: "add-transfer", label: OBJECTS_COPY.addTransfer },
      { name: "test-purchase", label: OBJECTS_COPY.test },
    ]);
    const run = (actionName: string) =>
      live(() =>
        (add.onAccessibilityAction as (e: unknown) => void)({
          nativeEvent: { actionName },
        }),
      );
    await run("test-purchase");
    expect(tested).toHaveBeenCalledOnce();
    await run("add-transfer");
    expect(addedAs).toHaveBeenCalledExactlyOnceWith("transfer");
    await root.unmount();
  });

  it("leaves out Tester un achat while nothing is registered", async () => {
    testPurchase.set(null);
    const root = await mount(chrome());
    expect(named(ADD).accessibilityActions).toEqual([
      { name: "add-income", label: OBJECTS_COPY.addIncome },
      { name: "add-transfer", label: OBJECTS_COPY.addTransfer },
    ]);
    await root.unmount();
  });
});
