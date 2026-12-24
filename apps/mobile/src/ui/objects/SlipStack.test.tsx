// The slips in the pocket's mouth (home redesign P2).
import { type SlipView, stackSlips } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, flatten, render } from "@/test/native-host";
import {
  choose,
  drawn,
  focused,
  last,
  motionOff,
  named,
  press,
  timed,
} from "./testing";

vi.mock("react-native", () => import("./testing").then((m) => m.reactNative));
/** Where each spring went. */
const sprung = vi.hoisted(() => [] as unknown[]);
vi.mock("react-native-reanimated", async () => ({
  ...(await (await import("./testing")).reanimated()),
  withSpring: (to: unknown) => {
    sprung.push(to);
    return to;
  },
}));
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("../plan/useOnline", () => ({
  writeErrorMessage: () => "Pocket ne répond pas.",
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
  timed.length = 0;
  motionOff.current = true;
  device.fontScale = 1;
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
});

describe("the slips", () => {
  const all = (slips: SlipView[], onAct = vi.fn(), onChoice = vi.fn()) => (
    <SlipStack
      slips={stackSlips(slips)}
      onAct={onAct}
      onChoice={onChoice}
      onMore={noop}
      onAll={noop}
      figure={{ current: "the figure" as never }}
    />
  );

  it("come after their heading, the front one first in the tree", () => {
    const tree = render(all([bill, pot, week]));
    expect(named("À faire, 3").accessibilityRole).toBe("header");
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

  it("swiped across, the front slip's words and one behind do nothing (AN-09)", () => {
    const onMore = vi.fn();
    render(
      <SlipStack
        slips={stackSlips([bill, pot])}
        onAct={noop}
        onChoice={noop}
        onMore={onMore}
        onAll={noop}
      />,
    );
    // Its moves came too late to be seen: only where it lifts tells.
    const across = (label: string, to: number) => {
      const p = named(label) as unknown as Record<string, (e: unknown) => void>;
      const at = (pageX: number) => ({
        nativeEvent: { pageX, pageY: 0, touches: [{}] },
      });
      p.onTouchStart?.(at(20));
      p.onPress?.(at(to));
    };
    across("Électricité, 68 € aujourd’hui", 120);
    expect(onMore).not.toHaveBeenCalled();
    across("Reprendre 180 €", 120);
    expect(front()).toBe("Électricité");
    across("Électricité, 68 € aujourd’hui", 22);
    expect(onMore).toHaveBeenCalledOnce();
  });

  it("beyond three, the last is a count that opens the list", () => {
    const four = [bill, pot, week, slip("d", "Clôturer")];
    const onAll = vi.fn();
    render(
      <SlipStack
        slips={stackSlips(four)}
        onAct={noop}
        onChoice={noop}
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

  // Doing a tip makes the next one wait.
  const TIP = slip("tip-1", "Voici ton reste");
  const NEXT_TIP = slip("tip-2", "La couleur");
  it.each([
    ["reduced motion", true],
    ["animations", false],
  ])(
    "a slip that comes with the save is the next in front (%s)",
    async (_, off) => {
      motionOff.current = off;
      vi.useFakeTimers();
      let saved = noop;
      const onAct = () =>
        new Promise<void>((r) => {
          saved = r;
        });
      for (const behind of [[], [pot]]) {
        focused.length = 0;
        drawn.length = 0;
        const root = await mount(all([TIP, ...behind], onAct as never));
        await live(() => press(named("Valider Voici ton reste")));
        await root.rerender(all([NEXT_TIP, ...behind], onAct as never));
        await live(() => saved());
        await live(() => vi.advanceTimersByTimeAsync(150));
        expect(front()).toBe("La couleur");
        // It rises where motion is on, and the figure doesn't get the focus.
        expect(
          drawn.some(
            (d) =>
              (
                flatten(d.props.style).transform as
                  | { translateY: number }[]
                  | undefined
              )?.[0]?.translateY === -6,
          ),
        ).toBe(!off);
        // (The host stand-in has no button to focus, so nothing is recorded.)
        expect(focused).toEqual([]);
        await root.unmount();
      }
      vi.useRealTimers();
    },
  );

  it("a slip that only opened its sheet shows no progress", async () => {
    const root = await mount(
      <SlipStack
        slips={stackSlips([bill])}
        onAct={() => new Promise<void>(noop)}
        onChoice={noop}
        asks={() => true}
        onMore={noop}
        onAll={noop}
      />,
    );
    await live(() => press(named("Valider Électricité")));
    expect(named("Valider Électricité").busy).toBe(false);
    await root.unmount();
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
    const error = last((p) => p.children === "Pocket ne répond pas.");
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

  describe("a transfer's Ignorer, in TalkBack's menu", () => {
    const IGNORE = { kind: "ignore" as const, label: "Ignorer" };
    const transfer: SlipView = {
      ...slip("t", "Mettre 126,40 €"),
      more: { text: "Le reste de novembre.", choices: [IGNORE] },
    };
    const words = () => named(/^Mettre 126,40 €, /);

    it("is there for that slip only", () => {
      render(all([bill]));
      expect(
        named("Électricité, 68 € aujourd’hui").accessibilityActions,
      ).toBeUndefined();
      render(all([transfer]));
      expect(words().accessibilityActions).toHaveLength(1);
    });

    it("once saved, the next slip is in front, with nothing moving", async () => {
      motionOff.current = false;
      const onAct = vi.fn();
      const onChoice = vi.fn();
      const root = await mount(all([transfer, bill], onAct, onChoice));
      await live(() => choose(words(), "Ignorer"));
      expect(onChoice).toHaveBeenCalledExactlyOnceWith(transfer, IGNORE);
      expect(onAct).not.toHaveBeenCalled();
      expect(front()).toBe("Électricité");
      await root.unmount();
    });

    it("the last one ignored, the figure takes the focus", async () => {
      motionOff.current = false;
      const root = await mount(all([transfer]));
      await live(() => choose(words(), "Ignorer"));
      expect(focused).toEqual([["the figure", "focus"]]);
      await root.unmount();
    });

    it("stays, with the error, when the save fails", async () => {
      const onChoice = vi.fn().mockRejectedValue(new Error("no"));
      const root = await mount(all([transfer, bill], vi.fn(), onChoice));
      await live(() => choose(words(), "Ignorer"));
      expect(front()).toBe("Mettre 126,40 €");
      expect(last((p) => p.children === "Pocket ne répond pas.")).toBeDefined();
      await root.unmount();
    });
  });

  it("goes down by its own height, taller with larger text", async () => {
    motionOff.current = false;
    vi.useFakeTimers();
    const root = await mount(all([bill, pot]));
    const card = () =>
      last((p, type) => type === "Animated.View" && p.onLayout !== undefined);
    await live(() =>
      (card().onLayout as (e: unknown) => void)({
        nativeEvent: { layout: { width: 344, height: 190 } },
      }),
    );
    await live(() => press(named("Valider Électricité")));
    expect(timed).toEqual([190]);
    await root.unmount();
    vi.useRealTimers();
  });

  it("a condition that lasts shows its slip again, newly read", async () => {
    const short = slip("short", "Il manque 52,15 €");
    const root = await mount(all([short, pot]));
    await live(() => press(named("Valider Il manque 52,15 €")));
    // The data hasn't followed yet.
    expect(front()).toBe("Reprendre 180 €");
    await root.rerender(all([slip("short", "Il manque 20 €"), pot]));
    expect(front()).toBe("Il manque 20 €");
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

  it("reviews the selected slip through cancellation and a live save, even from overflow", async () => {
    motionOff.current = false;
    vi.useFakeTimers();
    const review = Promise.withResolvers<"done" | "ignore" | false>();
    const onMore = vi
      .fn()
      .mockReturnValueOnce(Promise.resolve(false))
      .mockReturnValueOnce(review.promise);
    const onAct = vi.fn();
    const onAll = vi.fn();
    const extra = slip("extra", "Voyage", true);
    const show = (items: SlipView[]) => (
      <SlipStack
        slips={stackSlips(items)}
        onAct={onAct}
        onChoice={noop}
        onMore={onMore}
        onAll={onAll}
      />
    );
    const root = await mount(show([bill, pot, week, extra]));
    try {
      await live(() => press(named("Électricité, 68 € aujourd’hui")));
      expect(front()).toBe(bill.title);
      await live(() => press(named("et 2 autres")));
      await live(() => onAll.mock.calls[0]?.[0](extra));
      expect(front()).toBe(extra.title);
      await live(() => press(named("Valider Voyage")));
      expect(onAct).not.toHaveBeenCalled();
      await root.rerender(show([pot]));
      expect(front()).toBe(extra.title);
      expect(timed).toHaveLength(0);
      await live(() => review.resolve("done"));
      expect(timed).toHaveLength(1);
      await live(() => vi.advanceTimersByTimeAsync(150));
      expect(front()).toBe(pot.title);
    } finally {
      await root.unmount();
      vi.useRealTimers();
    }
  });

  it("does not collapse or focus the figure when Undo restores the departing slip", async () => {
    motionOff.current = false;
    vi.useFakeTimers();
    const root = await mount(all([bill]));
    try {
      await live(() => press(named("Valider Électricité")));
      expect(timed).toHaveLength(1);
      await root.rerender(all([]));
      await root.rerender(all([{ ...bill }]));
      await live(() => vi.advanceTimersByTimeAsync(800));
      expect(focused).toHaveLength(0);
      expect(front()).toBe(bill.title);
      const card = last(
        (p, type) => type === "Animated.View" && p.onLayout !== undefined,
      );
      expect(flatten(card.style).transform).toEqual([{ translateY: 0 }]);
    } finally {
      await root.unmount();
      vi.useRealTimers();
    }
  });

  it("a new live slip prevents a stale last-item collapse", async () => {
    motionOff.current = false;
    vi.useFakeTimers();
    const root = await mount(all([bill]));
    try {
      await live(() => press(named("Valider Électricité")));
      await root.rerender(all([week]));
      await live(() => vi.advanceTimersByTimeAsync(150));
      expect(front()).toBe(week.title);
      await live(() => vi.advanceTimersByTimeAsync(800));
      expect(focused).toHaveLength(0);
    } finally {
      await root.unmount();
      vi.useRealTimers();
    }
  });

  it("lets a fresh pending request override an in-tab choice, once, and ignores a vanished target", async () => {
    const show = (request?: { id: string | null }) => (
      <SlipStack
        slips={stackSlips([bill, pot, week])}
        request={request}
        onAct={noop}
        onChoice={noop}
        onMore={noop}
        onAll={noop}
      />
    );
    const root = await mount(show());
    await live(() => press(named(week.title)));
    expect(front()).toBe(week.title);
    const request = { id: pot.id };
    await root.rerender(show(request));
    expect(front()).toBe(pot.title);
    await live(() => press(named(week.title)));
    await root.rerender(show(request));
    expect(front()).toBe(week.title);
    await root.rerender(show({ id: "gone" }));
    expect(front()).toBe(bill.title);
    await root.unmount();
  });

  it("uses the reviewed slip’s last visible wording and respects reduced motion switching on before success", async () => {
    motionOff.current = false;
    const review = Promise.withResolvers<"done" | "ignore" | false>();
    const show = (items: SlipView[]) => (
      <SlipStack
        slips={stackSlips(items)}
        onAct={noop}
        onChoice={noop}
        onMore={() => review.promise}
        onAll={noop}
      />
    );
    const root = await mount(show([bill, pot]));
    try {
      await live(() => press(named("Électricité, 68 € aujourd’hui")));
      const corrected = { ...bill, title: "Nouvelle facture" };
      await root.rerender(show([corrected, pot]));
      expect(front()).toBe(corrected.title);
      motionOff.current = true;
      await root.rerender(show([pot]));
      expect(front()).toBe(corrected.title);
      await live(() => review.resolve("done"));
      expect(front()).toBe(pot.title);
      expect(timed).toHaveLength(0);
    } finally {
      await root.unmount();
    }
  });

  it("releases a vanished choice so a later sync does not bring it forward again", async () => {
    const root = await mount(all([bill, pot]));
    try {
      await live(() => press(named(pot.title)));
      await root.rerender(all([bill]));
      await root.rerender(all([bill, { ...pot }]));
      expect(front()).toBe(bill.title);
    } finally {
      await root.unmount();
    }
  });

  it("uses a fresh review callback for an item added while overflow is open", async () => {
    const onAll = vi.fn();
    const extra = slip("new", "Nouvelle facture", true);
    const oldHandler = vi.fn();
    const nextHandler = vi.fn();
    const show = (handler: typeof oldHandler, items: SlipView[]) => (
      <SlipStack
        slips={stackSlips(items)}
        onAct={noop}
        onChoice={noop}
        onMore={handler}
        onAll={onAll}
      />
    );
    const initial = [bill, pot, week, slip("d", "Autre")];
    const root = await mount(show(oldHandler, initial));
    try {
      await live(() => press(named("et 2 autres")));
      await root.rerender(show(nextHandler, [...initial, extra]));
      await live(() => onAll.mock.calls[0]?.[0](extra));
      expect(nextHandler).toHaveBeenCalledWith(extra);
      expect(oldHandler).not.toHaveBeenCalled();
    } finally {
      await root.unmount();
    }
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

  // M4: only what was pressed here moves.
  it("the slips behind slide for the choice, not for a later sync", async () => {
    motionOff.current = false;
    const root = await mount(all([bill, pot, week]));
    sprung.length = 0;
    await live(() => press(named("Point de la semaine")));
    // The chosen one rises, the one behind goes one place back.
    expect([...sprung].sort()).toEqual([0, 2]);
    sprung.length = 0;
    await root.rerender(all([pot, week]));
    expect(front()).toBe("Point de la semaine");
    expect(sprung).toEqual([]);
    await root.unmount();
  });

  it("the button goes under the words from 130 % text", () => {
    device.fontScale = 1.3;
    render(all([bill]));
    const card = drawn.find((d) => flatten(d.props.style).minHeight === 100);
    expect(flatten(card?.props.style).flexDirection).toBe("column");
  });

  it("widen the thin gap in every amount they print (AS-01b, RC8)", () => {
    const thin = "\u202F";
    const transfer = slip("t", `Reprendre 1${thin}180 €`);
    const spent = {
      ...slip("w", "Point de la semaine"),
      detail: `1${thin}250 € dépensé`,
    };
    render(all([spent, transfer]));
    const own = (children: unknown): string =>
      Array.isArray(children)
        ? children.map(own).join("")
        : typeof children === "string"
          ? children
          : "";
    const bare = drawn.filter(
      (d) => d.type === "Text" && /\d\u202F\d/.test(own(d.props.children)),
    );
    expect(bare.map((d) => own(d.props.children))).toEqual([]);
    expect(
      drawn.some(
        (d) =>
          d.type === "Text" &&
          d.props.children === thin &&
          Number(flatten(d.props.style).letterSpacing) > 0,
      ),
    ).toBe(true);
  });
});
