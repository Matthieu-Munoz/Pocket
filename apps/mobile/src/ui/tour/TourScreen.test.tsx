// The tour on a phone (onboarding design § The tour): five gestures on an
// example month, by touch and with TalkBack, and what each way out answers.
import {
  TOUR_COPY as C,
  DISCOVER_COPY,
  formatMoney,
  TOUR_END,
  TOUR_LINES,
  TOUR_START,
  type TourAction,
  type TourState,
  tourReducer,
  tourText,
} from "@pocket/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  answering,
  focused,
  left,
  named,
  onScreen,
  press,
  pressBack,
  resetLive,
  said,
  texts,
} from "@/test/live-host";
import { type Live, live, mount } from "@/test/live-render";
import { phone, reset } from "@/test/motion-host";
import { device } from "@/test/native-host";

type Finger = { x?: number; absoluteY?: number; canceled?: boolean };
type Pan = Record<
  "onBegin" | "onActivate" | "onUpdate" | "onDeactivate",
  ((e: Finger) => void) | undefined
> & { testID: string; enabled?: boolean };
const pans = vi.hoisted(() => new Map<string, Pan>());
const haptic = vi.hoisted(() => vi.fn());
/** Whether the tour is the screen on top: a screen may be pushed over it. */
const top = vi.hoisted(() => ({
  set: undefined as ((focused: boolean) => void) | undefined,
}));

vi.mock("react-native", () =>
  import("@/test/live-host").then((m) => m.reactNative),
);
vi.mock("../../../modules/pocket-edges", async () => {
  const { reactNative } = await import("@/test/live-host");
  return { KeepsEdges: reactNative.View };
});
vi.mock("expo-router", async () => {
  const { useEffect, useState } = await import("react");
  return {
    useFocusEffect: (effect: () => undefined | (() => void)) => {
      const [on, setOn] = useState(true);
      top.set = setOn;
      useEffect(() => (on ? effect() : undefined), [on, effect]);
    },
  };
});
vi.mock("react-native-reanimated", async () => {
  const { reanimated } = await import("@/test/motion-host");
  const { reactNative } = await import("@/test/live-host");
  type Landed = (finished: boolean) => void;
  return {
    ...reanimated,
    default: {
      View: reactNative.View,
      Text: reactNative.Text,
      createAnimatedComponent: (component: unknown) => component,
    },
    useAnimatedProps: (props: () => unknown) => props(),
    withSequence: (...steps: unknown[]) => steps.at(-1),
    withTiming: (to: number, config: object, landed?: Landed) => {
      landed?.(true);
      return reanimated.withTiming(to, config as never);
    },
    withSpring: (to: number, config: object, landed?: Landed) => {
      landed?.(true);
      return reanimated.withSpring(to, config as never);
    },
  };
});
vi.mock("react-native-gesture-handler", async () => {
  const { View } = await import("@/test/native-host");
  return {
    GestureDetector: ({ children }: { children: ReactNode }) => children,
    GestureHandlerRootView: View,
    usePanGesture: (pan: Pan) => {
      pans.set(pan.testID, pan);
      return {};
    },
  };
});
vi.mock("react-native-svg", () => {
  const Drawn = ({ children }: { children?: ReactNode }) => children ?? null;
  return {
    default: Drawn,
    ClipPath: Drawn,
    Defs: Drawn,
    G: Drawn,
    LinearGradient: Drawn,
    Path: Drawn,
    Pattern: Drawn,
    Rect: Drawn,
    Stop: Drawn,
  };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 20, left: 0, right: 0 }),
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../system/haptics", () => ({ haptic }));
vi.mock("../objects/FadedHatch", async () => {
  const { View } = (await import("@/test/live-host")).reactNative;
  return { FadedHatch: () => <View testID="hatch" /> };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/Tooltip", () => ({
  usePlainTooltip: () => ({ show: () => {}, tooltip: null }),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/FormSheet", async () => {
  const { reactNative } = await import("@/test/live-host");
  type Sheet = {
    title: string;
    children: ReactNode;
    keypad?: (inset: number) => ReactNode;
    action: (close: () => void) => ReactNode;
    onClose: () => void;
  };
  const { Pressable, View } = reactNative;
  return {
    FormSheet: (p: Sheet) => (
      <View testID={`sheet-${p.title}`}>
        <Pressable accessibilityLabel="Fermer" onPress={p.onClose} />
        {p.children}
        {p.action(p.onClose)}
        {p.keypad?.(0)}
      </View>
    ),
    SheetButton: (p: {
      label: string;
      foot?: boolean;
      onPress: () => void;
    }) => (
      <Pressable
        testID={p.foot ? `48 ${p.label}` : undefined}
        accessibilityLabel={p.label}
        onPress={p.onPress}
      />
    ),
  };
});
vi.mock("../objects/SheetKeypad", async () => {
  const { Pressable } = (await import("@/test/live-host")).reactNative;
  return {
    SheetKeypad: ({ onKey }: { onKey: (key: string) => void }) =>
      ["2", "4", "9", "0", "back"].map((key) => (
        <Pressable
          key={key}
          accessibilityLabel={`touche ${key}`}
          onPress={() => onKey(key)}
        />
      )),
  };
});

const { TourScreen } = await import("./TourScreen");

const ways = {
  onSkip: vi.fn(),
  onEnd: vi.fn(),
  onPrepare: vi.fn(),
  onLater: vi.fn(),
  onLeave: vi.fn(),
};
let app: Live | null = null;
async function open(start: TourState = TOUR_START, replay = false) {
  app = await mount(<TourScreen start={start} replay={replay} {...ways} />);
  for (const { key } of TOUR_LINES) await wide(`plan-${key}`);
}
/** A view is laid out 300 dp wide. */
async function wide(name: string, width = 300) {
  const view = named(name);
  if (!view) return;
  await live(() =>
    (view.onLayout as (e: unknown) => void)({
      nativeEvent: { layout: { width, height: 46 } },
    }),
  );
}
const wait = (ms: number) =>
  live(async () => void (await vi.advanceTimersByTimeAsync(ms)));

/** The finger on `name`, through these places, then up. */
async function drag(name: string, places: Finger[], canceled = false) {
  const pan = () => pans.get(name) as Pan;
  const first = places[0] as Finger;
  const last = places.at(-1) as Finger;
  await live(() => {
    pan().onBegin?.(first);
    pan().onActivate?.(first);
  });
  for (const at of places) await live(() => pan().onUpdate?.(at));
  return async () => live(() => pan().onDeactivate?.({ ...last, canceled }));
}

const next: TourAction = { type: "next" };
const PLAN = TOUR_LINES.map(
  ({ key }): TourAction => ({ type: "plan", line: key }),
);
const play = (...actions: TourAction[]) =>
  actions.reduce(tourReducer, TOUR_START);
const TWO = play({ type: "pay" }, next);
const THREE = PLAN.concat(next).reduce(tourReducer, TWO);
const SPEND: TourAction = { type: "spend", line: "courses", amount: 2_400 };
const FOUR = [SPEND, next].reduce(tourReducer, THREE);
const FIVE = ([{ type: "test" }, next] as TourAction[]).reduce(
  tourReducer,
  FOUR,
);
const JUNE: TourState = { ...FIVE, month: 6, arrived: true };
const LAST: TourState = { ...JUNE, gesture: TOUR_END };
const sentence = (s: TourState, replay = false) => {
  const { title, detail } = tourText(s, { replay });
  return detail ? `${title} ${detail}` : title;
};
const figure = () => onScreen("tour-figure").accessibilityLabel;
const line = (key: string) => {
  const found = TOUR_LINES.find((l) => l.key === key);
  if (!found) throw new Error(key);
  return found;
};
const [loyer, courses] = [line("loyer"), line("courses")];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("requestAnimationFrame", (run: () => void) =>
    setTimeout(run, 16),
  );
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  resetLive();
  reset();
  pans.clear();
  haptic.mockClear();
  for (const way of Object.values(ways)) way.mockClear();
  Object.assign(device, { width: 360, height: 780, fontScale: 1 });
});
afterEach(async () => {
  await app?.unmount();
  app = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("gesture 1: the pay goes in the pocket", () => {
  it("asks, on an example, with nothing to continue to", async () => {
    await open();
    expect(texts()).toEqual(
      expect.arrayContaining(["Glisse ta paie dans la poche.", C.example]),
    );
    expect(named(C.progress(0))).not.toBeNull();
    expect(named(C.continue)).toBeNull();
    expect(named(C.back)).toBeNull();
  });

  it("a slip dragged past the pocket's edge goes in, with one tick", async () => {
    await open();
    const up = await drag("tour-pay", [{ absoluteY: 100 }, { absoluteY: 139 }]);
    expect(named(C.paySpoken)).not.toBeNull();
    await up();
    await wait(1000);
    expect(named(C.paySpoken)).toBeNull();
    expect(haptic.mock.calls).toEqual([["segmentTick"]]);
    expect(figure()).toBe("2000 euros");
    expect(named(C.continue)).not.toBeNull();
  });

  it("let go before it, or taken by the list, it goes back up", async () => {
    await open();
    await (await drag("tour-pay", [{ absoluteY: 100 }, { absoluteY: 138 }]))();
    await (
      await drag("tour-pay", [{ absoluteY: 100 }, { absoluteY: 180 }], true)
    )();
    await wait(1000);
    expect(named(C.paySpoken)).not.toBeNull();
    expect(haptic).not.toHaveBeenCalled();
  });

  it("a tap does it too, and TalkBack hears what happened once", async () => {
    await open();
    expect(onScreen(C.paySpoken).accessibilityRole).toBe("button");
    await press(C.paySpoken);
    await wait(1000);
    const done = sentence(play({ type: "pay" }));
    expect([...said, ...focused].filter((s) => s === done)).toEqual([done]);
  });
});

describe("gesture 2: colour what is planned", () => {
  it("the figure goes down with the finger, to the euro", async () => {
    await open(TWO);
    const up = await drag("plan-loyer", [{ x: 10 }, { x: 60 }]);
    expect(figure()).toBe("1844 euros");
    await up();
    await wait(1000);
    // Under a third: it goes back, and so does the figure.
    expect(figure()).toBe("2000 euros");
    expect(named(C.planLine(loyer))).not.toBeNull();
    expect(haptic).not.toHaveBeenCalled();
  });

  it("let go past a third, or tapped, the line is full: a tick, and its words", async () => {
    await open(TWO);
    await (await drag("plan-loyer", [{ x: 10 }, { x: 120 }]))();
    await press(C.planLine(courses));
    await wait(1000);
    expect(haptic.mock.calls).toEqual([["segmentTick"], ["segmentTick"]]);
    expect(said).toEqual([
      C.plannedSaid(loyer, 122_000),
      C.plannedSaid(courses, 90_000),
    ]);
    expect(onScreen(C.planned(loyer)).disabled).toBe(true);
    expect(figure()).toBe("900 euros");
  });

  it("the sentence and Continuer wait for the last colour", async () => {
    await open(TWO);
    for (const l of TOUR_LINES) await press(C.planLine(l));
    expect(named(C.continue)).toBeNull();
    expect(texts()).toContain("Colorie ce qui est prévu.");
    await wait(450);
    expect(named(C.continue)).not.toBeNull();
    const made = PLAN.reduce(tourReducer, TWO);
    expect(said.filter((s) => s === sentence(made))).toHaveLength(1);
  });

  it("Loyer and Voyage leave before the next gesture; pressed again, at once", async () => {
    const made = PLAN.reduce(tourReducer, TWO);
    await open(made);
    await press(C.continue);
    expect(named(C.progress(1))).not.toBeNull();
    await wait(150);
    expect(named(C.progress(2))).not.toBeNull();
    await app?.unmount();
    await open(made);
    await press(C.continue);
    await press(C.continue);
    expect(named(C.progress(2))).not.toBeNull();
  });

  it("back while they leave stays with the way back", async () => {
    await open(PLAN.reduce(tourReducer, TWO));
    await press(C.continue);
    await press(C.back);
    await wait(1000);
    expect(named(C.progress(0))).not.toBeNull();
    expect(named(C.paySpoken)).not.toBeNull();
  });
});

describe("gesture 3: note an expense", () => {
  const sheet = `sheet-${C.noteTitle}`;

  it("asks for an amount first, then its line answers", async () => {
    await open(THREE);
    await press(C.addExpense);
    await press("Courses");
    expect(named(sheet)).not.toBeNull();
    expect(texts()).toContain(C.noteMissing);
    await press("touche 2");
    await press("touche 4");
    expect(texts()).toContain(C.noteHint);
    await press("Courses");
    await wait(1000);
    expect(named(sheet)).toBeNull();
    expect(texts()).toContain(`reste ${formatMoney(29_600)}`);
    expect(figure()).toBe("600 euros");
    expect(named(C.continue)).not.toBeNull();
    // The sheet's window has gone: only then is TalkBack asked to move.
    // Until then the bar is kept from it, or its first arrow takes the focus.
    expect(onScreen("tour-bar").importantForAccessibility).toBe(
      "no-hide-descendants",
    );
    await wait(1500);
    expect(focused.at(-1)).toContain("Ta ligne raccourcit");
    await wait(1500);
    expect(onScreen("tour-bar").importantForAccessibility).toBe("auto");
  });

  it("closed and opened again, it is a new expense", async () => {
    await open(THREE);
    await press(C.addExpense);
    await press("touche 9");
    await press("Fermer");
    await press(C.addExpense);
    expect(onScreen("note-amount").accessibilityLabel).not.toContain("9");
  });

  it("over its line, the month's rest pays for it", async () => {
    await open(
      [{ ...SPEND, line: "sorties", amount: 90_000 } as TourAction].reduce(
        tourReducer,
        THREE,
      ),
    );
    expect(texts()).toEqual(expect.arrayContaining(["dépassé", "Il manque"]));
    expect(figure()).toBe("200 euros");
  });
});

describe("gesture 4: test a purchase", () => {
  const sheet = `sheet-${C.test}`;

  it("a tap on Add shows what holding it shows, and back puts it away", async () => {
    await open(FOUR);
    expect(named(C.test)).toBeNull();
    await press(C.addExpense);
    expect(named(C.test)).not.toBeNull();
    await pressBack();
    await wait(1000);
    expect(named(C.test)).toBeNull();
    expect(named(C.progress(3))).not.toBeNull();
  });

  it("the tap takes TalkBack to it, and its own menu leaves nothing over the page", async () => {
    await open(FOUR);
    await press(C.addExpense);
    await wait(50);
    expect(focused.at(-1)).toBe(C.test);
    await act(C.addExpense, "test");
    await wait(1000);
    expect(named(sheet)).not.toBeNull();
    expect(named(C.test)).toBeNull();
    expect(named(`48 ${C.understood}`)).not.toBeNull();
  });

  it("held after a tap, sliding away and lifting puts it back", async () => {
    await open(FOUR);
    await press(C.addExpense);
    const at = (name: string, pageX: number) =>
      live(() =>
        (answering(name)[name] as (e: unknown) => void)({
          nativeEvent: { pageX, pageY: 700, touches: [{}] },
        }),
      );
    await at("onTouchStart", 200);
    await wait(500);
    expect(named(C.test)).not.toBeNull();
    await at("onTouchMove", 20);
    await at("onTouchEnd", 20);
    await wait(1000);
    expect(named(C.test)).toBeNull();
  });

  it("TalkBack has it in Add's own actions; the price is adjustable", async () => {
    await open(FOUR);
    await act(C.addExpense, "test");
    expect(named(sheet)).not.toBeNull();
    const slider = onScreen(C.price);
    expect(slider.accessibilityRole).toBe("adjustable");
    expect(slider.accessibilityValue).toMatchObject({ text: "120 euros" });
    await act(C.price, "increment");
    await act(C.price, "increment");
    await wait(600);
    expect(onScreen(C.price).accessibilityValue).toMatchObject({
      text: "220 euros",
    });
    expect(said).toEqual([`Oui. Il te restera ${formatMoney(38_000)}.`]);
    await press(C.understood);
    await wait(1000);
    expect(named(sheet)).toBeNull();
    expect(texts()).toContain("Tu sais avant d’acheter.");
    await wait(1500);
    expect(focused.at(-1)).toContain("Tu sais avant d’acheter.");
  });

  it("the finger slides the price, by tens of euros", async () => {
    await open(FOUR);
    await act(C.addExpense, "test");
    await wide(C.price, 330);
    const slider = onScreen(C.price);
    await live(() =>
      (slider.onResponderMove as (e: unknown) => void)({
        nativeEvent: { locationX: 315 },
      }),
    );
    expect(texts()).toContain("Pas d’un coup. En deux fois, oui.");
    expect(onScreen(C.price).accessibilityValue).toMatchObject({
      text: "1200 euros",
    });
  });

  it("closed without Compris, the gesture is still to make", async () => {
    await open(FOUR);
    await act(C.addExpense, "test");
    await press("Fermer");
    expect(named(C.continue)).toBeNull();
  });
});

describe("gesture 5: the months ahead", () => {
  it("is one adjustable control; June is where it was going", async () => {
    await open(FIVE);
    const months = onScreen(C.months);
    expect(months.accessibilityRole).toBe("adjustable");
    expect(months.accessibilityValue).toMatchObject({
      text: "décembre, 200 euros de côté",
    });
    for (let i = 0; i < 6; i++) await act(C.months, "increment");
    expect(texts()).toContain("De côté fin juin");
    expect(said).toEqual([sentence(JUNE)]);
    await act(C.months, "decrement");
    expect(named(C.continue)).not.toBeNull();
    expect(said).toHaveLength(1);
  });

  it("follows the finger from where it lands", async () => {
    await open(FIVE);
    await wide(C.months, 350);
    const at = async (name: string, locationX: number) => {
      let answer: unknown;
      await live(() => {
        answer = (onScreen(C.months)[name] as (e: unknown) => unknown)({
          nativeEvent: { locationX },
        });
      });
      return answer;
    };
    // Held: Android's own scrolling can't take the finger back.
    expect(await at("onResponderGrant", 120)).toBe(true);
    expect(texts()).toContain("De côté fin février");
    await at("onResponderMove", 400);
    expect(texts()).toContain("De côté fin juin");
    expect(texts()).toContain(
      `${formatMoney(140_000)} sur ${formatMoney(140_000)}`,
    );
  });
});

describe("the end", () => {
  it("empties the example, says so to its owner once, and offers setup", async () => {
    await open(JUNE);
    await press(C.continue);
    await wait(1000);
    expect(ways.onEnd).toHaveBeenCalledTimes(1);
    expect(figure()).toBe("0 euro");
    expect(texts()).not.toContain(C.example);
    expect(named(C.skip)).toBeNull();
    await press(C.later);
    expect(ways.onLater).toHaveBeenCalledTimes(1);
    await press(C.prepare);
    expect(ways.onPrepare).toHaveBeenCalledTimes(1);
  });

  it("a replay promises no step: one button, back to Découvrir", async () => {
    await open(LAST, true);
    expect(texts()).toContain("À toi.");
    expect(named(C.prepare)).toBeNull();
    expect(named(C.later)).toBeNull();
    await press(C.finish);
    expect(ways.onLeave).toHaveBeenCalledTimes(1);
  });
});

describe("the ways out", () => {
  it("Passer hands over what was made", async () => {
    await open(THREE);
    await press(C.skip);
    expect(ways.onSkip).toHaveBeenCalledWith(THREE);
  });

  it("Android's back goes a gesture back, then leaves the app", async () => {
    await open(TWO);
    await pressBack();
    expect(named(C.paySpoken)).not.toBeNull();
    await pressBack();
    expect(left.app).toBe(1);
    expect(ways.onLeave).not.toHaveBeenCalled();
  });

  it("in a replay, back on the first gesture returns to Découvrir", async () => {
    await open(TOUR_START, true);
    await press(DISCOVER_COPY.back);
    await pressBack();
    expect(ways.onLeave).toHaveBeenCalledTimes(2);
    expect(left.app).toBe(0);
  });

  it("under a screen a reminder opened, Android's back is that screen's", async () => {
    const pops = vi.fn(() => true);
    const { BackHandler } = await import("react-native");
    // The navigator's own listener is there before the tour's.
    BackHandler.addEventListener("hardwareBackPress", pops);
    await open(TWO, true);
    await live(() => top.set?.(false));
    await pressBack();
    expect(pops).toHaveBeenCalledTimes(1);
    expect(named(C.paySpoken)).toBeNull();
    await live(() => top.set?.(true));
    await pressBack();
    expect(pops).toHaveBeenCalledTimes(1);
    expect(named(C.paySpoken)).not.toBeNull();
  });

  it("TalkBack goes to each new gesture's sentence", async () => {
    await open(play({ type: "pay" }));
    await press(C.continue);
    await wait(50);
    expect(focused.at(-1)).toBe(sentence(TWO));
  });
});

it("with animations removed, everything is there at once", async () => {
  phone.reduced = true;
  await open();
  await press(C.paySpoken);
  expect(figure()).toBe("2000 euros");
  await press(C.continue);
  for (const l of TOUR_LINES) await press(C.planLine(l));
  await wait(0);
  await press(C.continue);
  expect(named(C.progress(2))).not.toBeNull();
  expect(named("hatch")).toBeNull();
  await press(C.addExpense);
  for (const key of ["9", "0", "0"]) await press(`touche ${key}`);
  await press("Courses");
  expect(texts()).toContain("dépassé");
  expect(named("hatch")).not.toBeNull();
  const { moves } = await import("@/test/motion-host");
  expect(moves.filter((m) => m.how !== "set")).toEqual([]);
});

it.each([
  { height: 568, fontScale: 1 },
  { height: 780, fontScale: 1.3 },
  { height: 780, fontScale: 2 },
])(
  "$height dp at $fontScale: the stage scrolls, the button stays",
  async (size) => {
    Object.assign(device, size);
    await open(play({ type: "pay" }));
    const inside = (name: string, holder: string) => {
      const words = (node: unknown): boolean => {
        if (Array.isArray(node)) return node.some(words);
        const props = (node as { props?: Record<string, unknown> })?.props;
        if (!props) return false;
        return props.testID === name || words(props.children);
      };
      return words(onScreen(holder).children);
    };
    expect(inside("tour-stage", "tour-scroll")).toBe(true);
    expect(inside("tour-foot", "tour-scroll")).toBe(false);
    expect(named(C.continue)).not.toBeNull();
  },
);
