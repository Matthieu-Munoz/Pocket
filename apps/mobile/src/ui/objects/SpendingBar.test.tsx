// The spending lines as levels, open one at a time (home redesign P3).
import type { BarView, Id, UnplannedBarView } from "@pocket/shared";
import { size } from "@pocket/tokens";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { flatten, render } from "@/test/native-host";
import { drawn, last, motionOff, named, press } from "./testing";

vi.mock("react-native", () => import("./testing").then((m) => m.reactNative));
vi.mock("react-native-reanimated", () =>
  import("./testing").then((m) => m.reanimated()),
);
vi.mock("react-native-svg", () => import("./testing").then((m) => m.svg));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/Button", async () => {
  const { reactNative } = await import("./testing");
  return {
    Button: (props: Record<string, unknown>) => (
      <reactNative.Pressable {...props} />
    ),
  };
});
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));
const reveal = vi.hoisted(() => vi.fn());
vi.mock("../system/screen-scroll", () => ({
  useRevealAboveDock: () => reveal,
}));
// The panel's height is known once it has laid out: PANEL here, told once
// per opening.
const PANEL = 200;
vi.mock("./Unfold", async () => {
  const { useEffect } = await import("react");
  return {
    Unfold: ({
      open,
      onOpened,
      children,
    }: {
      open: boolean;
      onOpened?: (height: number) => void;
      children: import("react").ReactNode;
    }) => {
      useEffect(() => {
        if (open) onOpened?.(200);
      }, [open]);
      return open ? children : null;
    },
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SourceBar, SpendingBars } = await import("./SpendingBar");
const { levelOffset } = await import("./SlantedLevel");

const bar = (id: string, over: Partial<BarView> = {}): BarView => ({
  id: id as Id,
  name: id,
  icon: "shopping_cart",
  color: "menthe",
  level: 0.37,
  over: false,
  outline: false,
  planned: false,
  end: null,
  spoken: `${id}, reste 13 euros cette semaine`,
  panel: {
    sentence: [
      { text: "Il reste ", look: "text" },
      { text: "13 €", look: "amount" },
      { text: " jusqu’à dimanche", look: "text" },
    ],
    second: null,
    history: {
      columns: [
        { label: "nov.", amount: "141", level: 1, current: false },
        { label: "déc.", amount: "64", level: 0.45, current: true },
      ],
      usual: "D’habitude 147 € par mois",
      spoken: "novembre 141 euros, décembre 64 euros",
    },
    actions: [
      { kind: "add", label: "Ajouter" },
      { kind: "operations", label: "Opérations" },
    ],
  },
  ...over,
});
const unplanned: UnplannedBarView = {
  visible: true,
  name: "Hors plan",
  end: "3 dépenses",
  spoken: "Hors plan, 42 euros 50, 3 dépenses",
  sentence: [
    { text: "42,50 €", look: "amount" },
    { text: " dépensés", look: "text" },
  ],
  rows: [{ id: "q" as Id, name: "Quincaillerie", amount: "21,10 €" }],
};
const list = (onAction = vi.fn(), home = false) => (
  <SpendingBars
    reveal={home}
    bars={[
      bar("Courses"),
      bar("Cadeaux", { spoken: "Cadeaux, reste 105 euros" }),
    ]}
    unplanned={unplanned}
    onAction={onAction}
  />
);
const isOpen = (label: string | RegExp) =>
  (named(label).accessibilityState as { expanded: boolean }).expanded;

beforeEach(() => {
  drawn.length = 0;
  motionOff.current = true;
});

describe("the spending bars", () => {
  it("say what the colour says, and show no amount closed", () => {
    const tree = render(list());
    expect(named("Courses, reste 13 euros cette semaine")).toBeDefined();
    expect(tree.nodes.some((n) => n.text.includes("€"))).toBe(false);
  });

  it("open one at a time, and close at a second tap", async () => {
    const root = await mount(list());
    await live(() => press(named(/^Courses, reste/)));
    expect(isOpen(/^Courses, reste/)).toBe(true);
    await live(() => press(named("Cadeaux, reste 105 euros")));
    expect(isOpen(/^Courses, reste/)).toBe(false);
    expect(isOpen("Cadeaux, reste 105 euros")).toBe(true);
    await live(() => press(named(unplanned.spoken)));
    expect(isOpen("Cadeaux, reste 105 euros")).toBe(false);
    await live(() => press(named(unplanned.spoken)));
    expect(isOpen(unplanned.spoken)).toBe(false);
    await root.unmount();
  });

  // `home.lines.reveal-above-the-dock` (D14.4): on Home only (`reveal`),
  // a line opened by a tap asks the screen to bring its bar and panel out
  // from under the dock, once per opening, never on closing; when the line
  // open above it is still closing, that line is handed over, so the screen
  // subtracts what its panel still shows when it measures (none under
  // reduced motion, where it closed at once), not the height it opened to.
  it("on Home, an opened line asks to clear the dock, once, with the line closing above", async () => {
    reveal.mockClear();
    const root = await mount(list(vi.fn(), true));
    expect(reveal).not.toHaveBeenCalled();
    await live(() => press(named(/^Courses, reste/)));
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(reveal.mock.calls[0]?.slice(1)).toEqual([PANEL, null]);
    const courses = reveal.mock.calls[0]?.[0];
    // Cadeaux opens while Courses, above it, closes.
    await live(() => press(named("Cadeaux, reste 105 euros")));
    expect(reveal).toHaveBeenCalledTimes(2);
    const [, tall, above] = reveal.mock.calls[1] ?? [];
    expect(tall).toBe(PANEL);
    expect(typeof above).toBe("object");
    expect(above).not.toBeNull();
    expect(above.node).toBe(courses);
    expect(typeof above.bar).toBe("number");
    // Closing doesn't scroll.
    await live(() => press(named("Cadeaux, reste 105 euros")));
    expect(reveal).toHaveBeenCalledTimes(2);
    // Courses again, with Cadeaux below closed: nothing above leaves.
    await live(() => press(named("Cadeaux, reste 105 euros")));
    await live(() => press(named(/^Courses, reste/)));
    expect(reveal.mock.calls.at(-1)?.slice(1)).toEqual([PANEL, null]);
    await root.unmount();
  });

  it("elsewhere (Comptes' loans, À venir, sheets) an opened line never scrolls", async () => {
    reveal.mockClear();
    const root = await mount(list());
    await live(() => press(named(/^Courses, reste/)));
    await live(() => press(named("Cadeaux, reste 105 euros")));
    expect(reveal).not.toHaveBeenCalled();
    await root.unmount();
  });

  it("the bar itself doesn't move or change when its panel opens", async () => {
    const root = await mount(list());
    const look = () => flatten(named(/^Courses, reste/).style);
    const before = look();
    await live(() => press(named(/^Courses, reste/)));
    expect(look()).toEqual(before);
    expect(before.paddingVertical).toBe(size.spendingBarGap / 2);
    await root.unmount();
  });

  it("an open bar meets its panel square, as web (FV-09)", async () => {
    const root = await mount(list());
    const bars = (from = 0) =>
      drawn
        .slice(from)
        .filter((d) => flatten(d.props.style).minHeight === size.spendingBar)
        .map((d) => flatten(d.props.style));
    const closed = bars()[0];
    expect(closed?.borderRadius).toBe(8);
    expect(closed?.borderBottomLeftRadius).toBe(8);
    const from = drawn.length;
    await live(() => press(named(/^Courses, reste/)));
    // The corners move on a shared value: the next drawing has them.
    await root.rerender(list());
    const [courses, cadeaux] = bars(from).slice(-3);
    expect(courses).toMatchObject({
      borderRadius: 8,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
    });
    expect(cadeaux?.borderBottomLeftRadius).toBe(8);
    await root.unmount();
  });

  it("the panel has the amount, six months as one image, and the actions", async () => {
    const onAction = vi.fn();
    const root = await mount(list(onAction));
    await live(() => press(named(/^Courses, reste/)));
    expect(named("novembre 141 euros, décembre 64 euros")).toMatchObject({
      accessible: true,
      role: "img",
    });
    press(named("Ajouter, Courses"));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Courses" }),
      { kind: "add", label: "Ajouter" },
    );
    await root.unmount();
  });

  it("overspent: no level, the hatch and the word; covering comes first", async () => {
    const over = bar("Sorties", {
      level: null,
      over: true,
      outline: true,
      end: "dépassé",
      spoken: "Sorties, 20 euros de trop",
    });
    over.panel.actions = [
      { kind: "cover", label: "Rattraper", amount: 2000 },
      ...over.panel.actions,
    ];
    const root = await mount(<SpendingBars bars={[over]} onAction={vi.fn()} />);
    expect(drawn.some((d) => d.type === "Pattern")).toBe(true);
    await live(() => press(named("Sorties, 20 euros de trop")));
    expect(named("Rattraper, Sorties").variant).toBe("tonal");
    expect(named("Ajouter, Sorties").variant).toBe("text");
    await root.unmount();
  });

  it("a level that reaches 0 is still drawn, to slide there", async () => {
    const at = (level: number) => (
      <SpendingBars bars={[bar("Courses", { level })]} onAction={vi.fn()} />
    );
    const root = await mount(at(0.2));
    const level = () =>
      last((p, type) => type === "View" && p.onLayout !== undefined);
    await live(() =>
      (level().onLayout as (e: unknown) => void)({
        nativeEvent: { layout: { width: 300, height: 46 } },
      }),
    );
    drawn.length = 0;
    await root.rerender(at(0));
    expect(drawn.some((d) => d.type === "Path")).toBe(true);
    await root.unmount();
  });

  it("the level is as wide as what is left, square when full", () => {
    expect(levelOffset(1, 300, 5)).toBe(0);
    expect(levelOffset(0.5, 300, 5)).toBe(-155);
    expect(levelOffset(0, 300, 5)).toBe(-305);
  });

  it("a little left is a rounded nub, never nothing (D16.3, FH-01)", () => {
    // Twice the bar's corner along its slanted end's foot: 16 + 5 at the top.
    expect(levelOffset(0.005, 300, 5)).toBe(21 - 305);
    expect(levelOffset(0.005, 300, 5, 4)).toBe(13 - 305);
    expect(levelOffset(0.2, 300, 5)).toBe(60 - 305);
  });

  it("near the end, the level is flush with the track's end, no slant (D16.3, FH-03, FA-17)", () => {
    expect(levelOffset(0.97, 300, 5)).toBe(0);
    // Within the slant's width of the end.
    expect(levelOffset(0.96, 100, 5)).toBe(0);
    expect(levelOffset(0.96, 300, 5)).toBe(288 - 305);
  });

  it("widen the thin gap in every amount of the panel (AS-01b, RC8)", async () => {
    const thin = "\u202F";
    const over = bar("Sorties", { spoken: "Sorties, ouvert" });
    over.panel.sentence = [
      { text: "20 €", look: "amount" },
      { text: `, 1${thin}250 € sur`, look: "text" },
      { text: `1${thin}230 €`, look: "planned" },
    ];
    over.panel.history = {
      columns: [],
      spoken: "",
      usual: `D’habitude 1${thin}200 € par mois`,
    };
    const root = await mount(<SpendingBars bars={[over]} onAction={vi.fn()} />);
    await live(() => press(named("Sorties, ouvert")));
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
    await root.unmount();
  });
});

// A source's amount at the bar's end is the choice: the name gives way, the
// amount keeps its € on its line (wave V, amounts of 1 000 € and more).
describe("Hors plan's panel (home.md § Interactions)", () => {
  const over = {
    ...unplanned,
    actions: [{ kind: "operations" as const, label: "Opérations" }],
  };
  const open = async (props: object) => {
    drawn.length = 0;
    const root = await mount(
      <SpendingBars bars={[]} unplanned={over} onAction={vi.fn()} {...props} />,
    );
    await live(() => press(named(unplanned.spoken)));
    return root;
  };

  it("an expense opens its operation; _Opérations_ the month's (TD-26, TD-27)", async () => {
    const onUnplanned = vi.fn();
    const onUnplannedRow = vi.fn();
    const root = await open({ onUnplanned, onUnplannedRow });
    const row = named("Quincaillerie, 21,10 €");
    expect(row.accessibilityRole).toBe("button");
    press(row);
    expect(onUnplannedRow).toHaveBeenCalledExactlyOnceWith("q");
    const action = named("Opérations, Hors plan");
    expect(action.variant).toBe("text");
    press(action);
    expect(onUnplanned).toHaveBeenCalledExactlyOnceWith(over.actions[0]);
    await root.unmount();
  });

  it("without a place to go, they only say", async () => {
    const root = await open({});
    expect(() => named("Quincaillerie, 21,10 €")).toThrow();
    expect(() => named("Opérations, Hors plan")).toThrow();
    await root.unmount();
  });
});

describe("a source bar's amount", () => {
  it("never shrinks under the name at 1.0", () => {
    const tree = render(
      <SourceBar
        name="Vacances d’été à la montagne"
        icon="beach_access"
        color="menthe"
        level={0.5}
        amount={"1\u202f240,00\u00a0€"}
        spoken="Vacances, 1 240 euros"
        onPress={() => {}}
      />,
    );
    // Its place in the row is the cross-fade's, around it.
    const layer = tree.parentOf(tree.text("1\u202f240,00\u00a0€"));
    expect(tree.parentOf(layer).style.flexShrink).toBe(0);
  });
});
