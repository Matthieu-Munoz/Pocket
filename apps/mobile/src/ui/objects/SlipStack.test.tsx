// The slips in the pocket's mouth (home redesign P2).
import { type SlipView, stackSlips } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, flatten, render } from "@/test/native-host";
import { drawn, focused, last, motionOff, named, press } from "./testing";

vi.mock("react-native", () => import("./testing").then((m) => m.reactNative));
vi.mock("react-native-reanimated", () =>
  import("./testing").then((m) => m.reanimated()),
);
vi.mock("../plan/useOnline", () => ({
  writeErrorMessage: () => "Le serveur ne répond pas.",
}));
vi.mock("../system/Button", async () => {
  const { reactNative } = await import("./testing");
  return {
    Button: ({
      accessibilityLabel,
      loading,
      onPress,
    }: Record<string, unknown>) => (
      <reactNative.Pressable
        accessibilityLabel={accessibilityLabel}
        busy={loading}
        onPress={onPress}
      />
    ),
  };
});
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SlipStack } = await import("./SlipStack");

const slip = (id: string, title: string, more = false): SlipView => ({
  id,
  key: "due",
  title,
  detail: "68 € aujourd’hui",
  button: "Valider",
  spoken: `Valider ${title}`,
  more: more ? { text: null, choices: [] } : null,
});
const bill = slip("a", "Électricité", true);
const pot = slip("b", "Reprendre 180 €");
const week = slip("c", "Point de la semaine");
const noop = () => {};

/** The front slip's title: the one whose words are a whole slip. */
const front = () => {
  const said = drawn.findLast((d) =>
    /, 68 € aujourd’hui$/.test(String(d.props.accessibilityLabel)),
  );
  return String(said?.props.accessibilityLabel).replace(/, 68.*$/, "");
};
const frame = () => live(() => new Promise((r) => setTimeout(r, 0)));

beforeEach(() => {
  drawn.length = 0;
  focused.length = 0;
  motionOff.current = true;
  device.fontScale = 1;
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
});

describe("the slips", () => {
  const all = (slips: SlipView[], onAct = vi.fn()) => (
    <SlipStack
      slips={stackSlips(slips)}
      onAct={onAct}
      onMore={noop}
      onAll={noop}
      figure={{ current: "the figure" as never }}
    />
  );

  it("are a group, the front one first in the tree", () => {
    const tree = render(all([bill, pot, week]));
    expect(named("À faire, 3")).toBeDefined();
    const said = tree.nodes
      .map((n) => n.props.accessibilityLabel)
      .filter(Boolean);
    expect(said).toEqual([
      "À faire, 3",
      "Électricité, 68 € aujourd’hui",
      "Valider Électricité",
      "Reprendre 180 €",
      "Point de la semaine",
    ]);
  });

  it("only a slip with more to say has words to press", () => {
    render(all([bill]));
    expect(named("Électricité, 68 € aujourd’hui").onPress).toBeDefined();
    drawn.length = 0;
    render(all([pot]));
    expect(named(/^Reprendre/).onPress).toBeUndefined();
  });

  it("beyond three, the last is a count that opens the list", () => {
    const four = [bill, pot, week, slip("d", "Clôturer")];
    const onAll = vi.fn();
    render(
      <SlipStack
        slips={stackSlips(four)}
        onAct={noop}
        onMore={noop}
        onAll={onAll}
      />,
    );
    press(named("et 2 autres"));
    expect(onAll).toHaveBeenCalledOnce();
  });

  it("go away only once the save resolved, the next one's button focused", async () => {
    let saved = noop;
    const onAct = vi.fn(
      () =>
        new Promise<void>((r) => {
          saved = r;
        }),
    );
    const root = await mount(all([bill, pot], onAct));
    await live(() => press(named("Valider Électricité")));
    expect(front()).toBe("Électricité");
    // A second tap while saving does nothing.
    await live(() => press(named("Valider Électricité")));
    expect(onAct).toHaveBeenCalledOnce();
    expect(named("Valider Électricité").busy).toBe(true);
    // The data may let go of it first: it stays until the save is said done.
    await root.rerender(all([pot], onAct));
    expect(front()).toBe("Électricité");
    await live(() => saved());
    expect(front()).toBe("Reprendre 180 €");
    await root.unmount();
  });

  it("with animations, wait for the slip to be behind the pocket", async () => {
    motionOff.current = false;
    vi.useFakeTimers();
    const root = await mount(all([bill, pot]));
    await live(() => press(named("Valider Électricité")));
    expect(front()).toBe("Électricité");
    await live(() => vi.advanceTimersByTimeAsync(150));
    expect(front()).toBe("Reprendre 180 €");
    await root.unmount();
    vi.useRealTimers();
  });

  it("the last one gone, the figure takes the focus", async () => {
    const root = await mount(all([bill]));
    await live(() => press(named("Valider Électricité")));
    expect(focused).toEqual([["the figure", "focus"]]);
    await root.unmount();
  });

  it("a failed save leaves the slip, with its error", async () => {
    const root = await mount(
      all([bill, pot], vi.fn().mockRejectedValue(new Error("no"))),
    );
    await live(() => press(named("Valider Électricité")));
    expect(front()).toBe("Électricité");
    expect(named("Valider Électricité").busy).toBe(false);
    const error = last((p) => p.children === "Le serveur ne répond pas.");
    expect(error.accessibilityLiveRegion).toBe("polite");
    await root.unmount();
  });

  it("a sheet closed without saving leaves it too", async () => {
    const root = await mount(
      all([bill, pot], vi.fn().mockResolvedValue(false)),
    );
    await live(() => press(named("Valider Électricité")));
    await frame();
    expect(front()).toBe("Électricité");
    await root.unmount();
  });

  it("comes back in its place after an undo", async () => {
    const root = await mount(all([bill, pot]));
    await live(() => press(named("Valider Électricité")));
    await root.rerender(all([pot]));
    expect(front()).toBe("Reprendre 180 €");
    await root.rerender(all([{ ...bill }, pot]));
    expect(front()).toBe("Électricité");
    await root.unmount();
  });

  it("one behind comes to the front, and nothing is done", async () => {
    const onAct = vi.fn();
    const root = await mount(all([bill, pot, week], onAct));
    await live(() => press(named("Point de la semaine")));
    expect(front()).toBe("Point de la semaine");
    expect(named("Électricité")).toBeDefined();
    expect(onAct).not.toHaveBeenCalled();
    await root.unmount();
  });

  it("the button goes under the words from 130 % text", () => {
    device.fontScale = 1.3;
    render(all([bill]));
    const card = drawn.find((d) => flatten(d.props.style).minHeight === 100);
    expect(flatten(card?.props.style).flexDirection).toBe("column");
  });
});
