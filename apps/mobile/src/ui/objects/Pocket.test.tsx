// The pocket, its figure, its pace and its account rows (home redesign P1).
import {
  type FigureView,
  figureView,
  type Id,
  OBJECTS_COPY,
  type PaceView,
  type PocketAccountRow,
} from "@pocket/shared";
import { Text } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, flatten, render } from "@/test/native-host";
import { drawn, last, motionOff, named, press, spokenOut } from "./testing";

vi.mock("react-native", () => import("./testing").then((m) => m.reactNative));
vi.mock("react-native-reanimated", () =>
  import("./testing").then((m) => m.reanimated()),
);
vi.mock("react-native-svg", () => import("./testing").then((m) => m.svg));
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/OverflowMenu", () => ({ OverflowMenu: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { FigureButton } = await import("./FigureButton");
const { PaceRow } = await import("./PaceRow");
const { Pocket } = await import("./Pocket");
const { PocketAccountRows } = await import("./PocketAccountRows");
const { figureType, fitFigure } = await import("./figure-fit");

const pace = {
  day: "19,53 €",
  week: "78,13 €",
  dayLabel: "Par jour, pendant 26 jours",
  weekLabel: "Jusqu’à dimanche, 4 jours",
  rows: [],
  spoken:
    "19 euros 53 par jour, 78 euros 13 jusqu’à dimanche. Voir ton rythme.",
  spokenPlain: "19 euros 53 par jour, 78 euros 13 jusqu’à dimanche.",
} as PaceView;
const view = {
  label: "Reste à dépenser",
  amount: 50785,
  text: "507,85 €",
  look: "swipe",
  under: [],
  pace,
  opens: "rest",
  spoken: "Reste à dépenser 507 euros 85. Voir le calcul.",
  announced: "Reste à dépenser, 507 euros 85",
} as FigureView;
const account: PocketAccountRow = {
  id: "cc" as Id,
  name: "Compte courant",
  icon: "account_balance",
  today: "1 482,35 €",
  planned: "1 253,60 €",
  until: null,
  spoken:
    "Compte courant, 1 482 euros 35 aujourd’hui, 1 253 euros 60 prévus au 4 janvier.",
};
const pages = [
  { key: "month", name: "Reste à dépenser", content: <Text>mois</Text> },
  { key: "accounts", name: "Comptes", content: <Text>comptes</Text> },
];
const noop = () => {};

beforeEach(() => {
  drawn.length = 0;
  spokenOut.length = 0;
  motionOff.current = false;
  device.fontScale = 1;
  device.width = 360;
  device.reader = false;
});

describe("the pocket's pages", () => {
  const scroller = () => last((_, type) => type === "ScrollView");
  const scrollTo = (x: number) =>
    live(() =>
      (scroller().onScroll as (e: unknown) => void)({
        nativeEvent: { contentOffset: { x, y: 0 } },
      }),
    );

  it("lays both out side by side, so the tallest sets one height", () => {
    const tree = render(<Pocket pages={pages} />);
    const both = ["mois", "comptes"].map((t) => tree.parentOf(tree.text(t)));
    expect(both[0]?.parent).toBe(both[1]?.parent);
    for (const page of both) expect(page.style.height).toBeUndefined();
  });

  it("leaves a vertical scroll to the page", () => {
    render(<Pocket pages={pages} />);
    const props = scroller();
    expect(props).toMatchObject({
      horizontal: true,
      pagingEnabled: true,
      nestedScrollEnabled: true,
    });
    expect(props.scrollEnabled).toBeUndefined();
  });

  it("keeps the hidden page out of the reading order, and says the new one", async () => {
    const root = await mount(<Pocket pages={pages} />);
    const hidden = () =>
      drawn
        .filter((d) => flatten(d.props.style).width === device.width - 32)
        .slice(-2)
        .map((d) => d.props.importantForAccessibility);
    expect(hidden()).toEqual(["auto", "no-hide-descendants"]);
    await scrollTo(328);
    expect(hidden()).toEqual(["no-hide-descendants", "auto"]);
    expect(spokenOut).toEqual(["Comptes, page 2 sur 2"]);
    expect(named("Comptes, page 2 sur 2").accessibilityState).toEqual({
      selected: true,
    });
    await root.unmount();
  });

  it("with TalkBack, nothing scrolls on its way: the dots turn the page", async () => {
    device.reader = true;
    const root = await mount(<Pocket pages={pages} />);
    await live(() => {});
    const before = drawn.length;
    await live(() => press(named("Comptes, page 2 sur 2")));
    expect(drawn.slice(before).some((d) => d.type === "ScrollView")).toBe(
      false,
    );
    const moved = last((p) => Array.isArray(flatten(p.style).transform));
    expect(flatten(moved.style).transform).toEqual([{ translateX: -328 }]);
    expect(spokenOut).toEqual(["Comptes, page 2 sur 2"]);
    await root.unmount();
  });

  it("a dot turns the page at once, whatever the pages passed on the way", async () => {
    const root = await mount(<Pocket pages={pages} />);
    await live(() => press(named("Comptes, page 2 sur 2")));
    await scrollTo(40);
    expect(named("Comptes, page 2 sur 2").accessibilityState).toEqual({
      selected: true,
    });
    expect(spokenOut).toEqual(["Comptes, page 2 sur 2"]);
    await root.unmount();
  });

  it("is as tall with one page as with two", () => {
    render(<Pocket pages={pages.slice(0, 1)} />);
    const height = (d: (typeof drawn)[number]) => {
      const s = flatten(d.props.style);
      return Number(s.height ?? s.minHeight ?? 0) + Number(s.marginBottom ?? 0);
    };
    expect(drawn.some((d) => height(d) === 6)).toBe(true);
    drawn.length = 0;
    render(<Pocket pages={pages} />);
    expect(drawn.some((d) => height(d) === 6)).toBe(true);
  });

  it("keeps the dots' room while it loads (D16.2)", () => {
    drawn.length = 0;
    render(<Pocket pages={pages} loading />);
    expect(
      drawn.some((d) => {
        const s = flatten(d.props.style);
        return d.props.testID === "pocket-no-dots" && s.height === 6;
      }),
    ).toBe(true);
  });

  it("names its dots, and has none for one page", () => {
    render(<Pocket pages={pages} />);
    expect(named(OBJECTS_COPY.pages)).toBeDefined();
    drawn.length = 0;
    const tree = render(
      <Pocket pages={pages.slice(0, 1)} foot="une seule page" />,
    );
    expect(drawn.some((d) => d.type === "ScrollView")).toBe(false);
    expect(drawn.some((d) => d.type === "Pressable")).toBe(false);
    expect(tree.text("une seule page")).toBeDefined();
  });

  it("widens the foot's amount and says it in words (AS-01b)", () => {
    const tree = render(
      <Pocket
        pages={pages.slice(0, 1)}
        foot={"1\u202f541,37\u00a0€ en tout"}
        footAmount={"1\u202f541,37\u00a0€"}
        footSpoken="1541 euros 37"
      />,
    );
    const gap = tree.nodes.find(
      (n) => n.type === "Text" && n.text === "\u202f",
    );
    expect(Number(gap?.style.letterSpacing)).toBeGreaterThan(0);
    expect(tree.nodes.some((n) => /\d\u202f\d/.test(n.text))).toBe(false);
    expect(named("1541 euros 37 en tout")).toBeDefined();
  });

  it("the blank blue has no handler", () => {
    const tree = render(<Pocket pages={pages} />);
    const pressed = tree.nodes.filter((n) => n.props.onPress);
    expect(pressed.map((n) => n.props.accessibilityLabel)).toEqual([
      "Reste à dépenser, page 1 sur 2",
      "Comptes, page 2 sur 2",
    ]);
  });
});

describe("the figure", () => {
  const figure = (v: FigureView, month?: "future" | "past") => (
    <Pocket
      month={month}
      pages={[
        {
          key: "m",
          name: v.label,
          content: (
            <FigureButton
              view={v}
              month="2026-12"
              writeKey="0"
              onPress={noop}
            />
          ),
        },
      ]}
    />
  );

  it("is one button that says all of it", () => {
    render(figure(view));
    expect(named(view.spoken).accessibilityRole).toBe("button");
  });

  it("in another month is text, not a button", () => {
    const tree = render(
      figure({ ...view, look: "pencil", opens: null }, "future"),
    );
    expect(drawn.some((d) => d.type === "Pressable")).toBe(false);
    // One span a character: the digits are in the figure's own.
    const digits = tree.nodes.find(
      (n) => n.text === "5" && !tree.parentOf(tree.parentOf(n)).style.opacity,
    );
    expect(
      tree.nodes.some((n) => n.style.fontFamily === "PocketHero-Pencil"),
    ).toBe(true);
    expect(digits).toBeDefined();
  });

  type Input = Parameters<typeof figureView>[0];
  const of = (forecast: number, more: Partial<Input> = {}) =>
    figureView({
      kind: "current",
      month: "2026-12",
      range: { start: "2026-12-05", end: "2027-01-04" },
      close: null,
      lateChange: 0,
      plannedMargin: 0,
      figures: { forecast, leftToSpend: forecast },
      pots: [],
      pace: null,
      ...more,
    } as unknown as Input);
  /** Whether TalkBack stops on this text. */
  const read = (tree: ReturnType<typeof render>, text: string) =>
    tree.text(text).props.importantForAccessibility !== "no";

  it.each([
    ["short", of(-5215), "pour tenir ton plan jusqu’au 4 janvier"],
    ["zero", of(0), "Ton plan utilise tout le budget."],
  ])("%s: TalkBack reads the sentence its name doesn't have", (_, v, line) => {
    expect(v.under).toEqual([line]);
    expect(v.spoken).not.toContain(line);
    expect(read(render(figure(v)), line)).toBe(true);
  });

  it("a past month's outcome is in its name, and read once", () => {
    const past = of(0, {
      kind: "closed",
      lateChange: 1250,
      close: { snapshot: { leftover: 12640 }, leftoverChoice: null },
    } as unknown as Partial<Input>);
    expect(past.under).toHaveLength(1);
    expect(read(render(figure(past)), past.under[0] ?? "")).toBe(false);
  });

  it("its label is the heading, a button or not", () => {
    const future = of(0, { kind: "future", plannedMargin: 48828 });
    expect(future.opens).toBeNull();
    const role = (tree: ReturnType<typeof render>, text: string) =>
      tree.text(text).props.accessibilityRole;
    expect(role(render(figure(future, "future")), future.label)).toBe("header");
    expect(named(future.spoken).accessible).toBe(true);
    expect(role(render(figure(view)), view.label)).toBe("header");
  });

  it("short of money, the label carries it: no minus, and what it is for", () => {
    const short = of(-5215);
    const tree = render(figure(short));
    expect(tree.text("Il manque")).toBeDefined();
    expect(tree.nodes.some((n) => n.text.includes("−"))).toBe(false);
    expect(tree.text(short.under[0] ?? "")).toBeDefined();
  });

  it("says a new amount once, and nothing when it stays", async () => {
    const at = (v: FigureView, writeKey: string) => (
      <FigureButton
        view={v}
        month="2026-12"
        writeKey={writeKey}
        onPress={noop}
      />
    );
    const root = await mount(at(view, "0"));
    await root.rerender(at(view, "1"));
    expect(spokenOut).toEqual([]);
    const next = { ...view, amount: 49785, text: "497,85 €", announced: "497" };
    await root.rerender(at(next, "2"));
    expect(spokenOut).toEqual(["497"]);
    await root.unmount();
  });

  it("rolls at any text size", async () => {
    device.fontScale = 1.5;
    const at = (v: FigureView, writeKey: string) => (
      <FigureButton
        view={v}
        month="2026-12"
        writeKey={writeKey}
        onPress={noop}
      />
    );
    const root = await mount(at(view, "0"));
    drawn.length = 0;
    await root.rerender(at({ ...view, amount: 49785, text: "497,85 €" }, "1"));
    // The columns' strips, each as far as its digit at the drawn height.
    const strips = drawn.filter((d) =>
      JSON.stringify(flatten(d.props.style).transform ?? "").includes(
        "translateY",
      ),
    );
    expect(strips.length).toBeGreaterThan(0);
    await root.unmount();
  });

  it("starts at 80, 64 from 1 000 €, 70 on a narrow phone; then shrinks to 22", () => {
    expect(figureType(50785, 360).euros.fontSize).toBe(80);
    expect(figureType(-100000, 360).euros.fontSize).toBe(64);
    expect(figureType(50785, 340).cents.fontSize).toBe(31);
    expect(fitFigure(80, 200, 260)).toBe(80);
    expect(fitFigure(80, 300, 150)).toBe(40);
    expect(fitFigure(80, 3000, 150)).toBe(22);
  });
});

describe("the pace", () => {
  it("is one button for the row", () => {
    const tree = render(<PaceRow pace={pace} onPress={noop} />);
    expect(named(pace.spoken).accessibilityRole).toBe("button");
    expect(tree.text("jusqu’à dimanche")).toBeDefined();
  });

  it("is pencil words, and no button, in a month to come", () => {
    const tree = render(
      <Pocket
        month="future"
        pages={[
          {
            key: "m",
            name: "m",
            content: <PaceRow pace={{ ...pace, week: null }} onPress={noop} />,
          },
        ]}
      />,
    );
    expect(drawn.some((d) => d.type === "Pressable")).toBe(false);
    expect(tree.text("19,53 €").style.fontFamily).toBe(
      "PocketNum-PencilSemiBold",
    );
  });
});

describe("the account rows", () => {
  const rows = (row: PocketAccountRow = account) =>
    render(
      <PocketAccountRows
        rows={[row]}
        note="aujourd’hui, puis au 4 janv."
        onAccount={noop}
      />,
    );

  it("each is a button that says both balances", () => {
    const tree = rows();
    expect(named(account.spoken).accessibilityRole).toBe("button");
    expect(tree.text("aujourd’hui, puis au 4 janv.")).toBeDefined();
  });

  it("the amounts go under the name from 130 % text", () => {
    device.fontScale = 1.3;
    const tree = rows();
    expect(tree.parentOf(tree.text("Compte courant")).style.flexDirection).toBe(
      "column",
    );
  });

  it("shows today alone without a planned amount", () => {
    const tree = rows({ ...account, planned: null });
    expect(
      tree.nodes.some((n) => n.style.fontFamily === "PocketNum-Pencil"),
    ).toBe(false);
  });
});
