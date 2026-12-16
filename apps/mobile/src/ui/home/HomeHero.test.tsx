// The hero's summary figures at large font sizes (10-accessibility § Text
// size and zoom: no clipped text, no truncated amount). The two columns sit
// centered side by side; when they don't fit the card's width (200 % on a
// 360dp screen) _cette semaine_ wraps under _par jour_, each still centered,
// instead of the centered pair overflowing both edges of the card.
import type { HeroView, MonthKey } from "@pocket/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  const chain: Record<string, () => unknown> = {};
  for (const name of [
    "springify",
    "damping",
    "stiffness",
    "mass",
    "reduceMotion",
    "duration",
  ])
    chain[name] = () => chain;
  return {
    default: { View, Text },
    FadeIn: chain,
    LinearTransition: chain,
    ReduceMotion: { Never: "never" },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withDelay: (_: number, value: unknown) => value,
    withSpring: (value: unknown) => value,
  };
});
// The SVG parts as host views carrying their props, named by `svg`.
vi.mock("react-native-svg", async () => {
  const { View } = await import("@/test/native-host");
  const part =
    (svg: string) =>
    ({ children, ...props }: { children?: ReactNode }) => (
      <View {...props} svg={svg}>
        {children}
      </View>
    );
  return {
    default: part("Svg"),
    Defs: part("Defs"),
    Pattern: part("Pattern"),
    Rect: part("Rect"),
  };
});
const focus = vi.hoisted(() => ({ active: true }));
vi.mock("expo-router", () => ({ useIsFocused: () => focus.active }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../splash/target", () => ({ useSplashTarget: () => {} }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/PocketShape", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketShape: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: ({ label, style }: { label: string; style?: unknown }) => (
      <Pressable style={style}>
        <Text>{`button:${label}`}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { HomeHero } = await import("./HomeHero");
const { Odometer } = await import("../objects/Odometer");
const { themeFor, withOpacity } = await import("../theme-map");
const { NNBSP, separatorSpacing } = await import("../pocket/separator");

const hero = {
  label: "Reste à dépenser",
  amount: 78565,
  text: "785,65 €",
  look: "swipe",
  summary: {
    perDay: "30,21 €",
    week: "120,86 €",
    spoken: "30 euros 21 par jour, 120 euros 86 cette semaine.",
  },
  sentence: null,
  status: null,
  lateChange: null,
  button: null,
  shortfall: 0,
  spoken: "Reste à dépenser, 785 euros 65.",
  hint: "Voir le détail",
} as HeroView;

describe.each([1, 2])(
  "the hero's summary figures at font scale %s",
  (fontScale) => {
    beforeEach(() => {
      device.fontScale = fontScale;
    });

    it("wraps the second column under the first when both don't fit", () => {
      const tree = render(
        <HomeHero
          hero={hero}
          month={"2026-12" as MonthKey}
          writeKey="k"
          onDetails={() => {}}
          onMove={() => {}}
          splashTarget={false}
        />,
      );
      const perDay = tree.text("30,21 €");
      const week = tree.text("120,86 €");
      const row = tree.commonParent(perDay, week);
      expect(row.style).toMatchObject({
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
      });
      // A column never grows past the card: its figure stays inside it.
      for (const figure of [perDay, week])
        expect(tree.itemIn(row, figure).style).toMatchObject({
          maxWidth: "100%",
        });
    });
  },
);

// The hero past zero (round 2, item 7, option a): the yellow swipe gives way
// to a hatched swipe of the same shape (`pocket.onBrand` stripes at 38 %,
// 2.5dp every 7dp, a 2dp outline at 55 %), the figure on it in
// `pocket.onBrand`, and the sentence in `pocket.onBrand` weight 600.
describe("the hero, negative", () => {
  const light = themeFor("light");
  const negative = {
    ...hero,
    amount: -4800,
    text: "−48,00 €",
    look: "over",
    summary: null,
    sentence: "48 € de plus que le plan ce mois-ci.",
    button: "move",
    shortfall: 4800,
  } as HeroView;
  const draw = (view: HeroView) =>
    render(
      <HomeHero
        hero={view}
        month={"2026-12" as MonthKey}
        writeKey="k"
        onDetails={() => {}}
        onMove={() => {}}
        splashTarget={false}
      />,
    );

  it("draws the hatched swipe: onBrand stripes at 38 %, 2.5dp every 7dp, a 2dp outline at 55 %", () => {
    const tree = draw(negative);
    const pattern = tree.nodes.find((n) => n.props.svg === "Pattern");
    expect(pattern?.props).toMatchObject({ width: 7, height: 7 });
    const stripe = tree.nodes.find(
      (n) => n.props.svg === "Rect" && n.parent === pattern?.id,
    );
    expect(stripe?.props).toMatchObject({
      width: 2.5,
      fill: light.pocket.onBrand,
      fillOpacity: 0.38,
    });
    // No ground: the blue shows between the stripes.
    expect(
      tree.nodes.filter(
        (n) => n.props.svg === "Rect" && n.parent === pattern?.id,
      ),
    ).toHaveLength(1);
    const svg = tree.nodes.find((n) => n.props.svg === "Svg");
    if (!svg) throw new Error("no hatch");
    expect(tree.parentOf(svg).style).toMatchObject({
      borderWidth: 2,
      borderColor: withOpacity(light.pocket.onBrand, 0.55),
      transform: [{ rotate: "-2deg" }],
      overflow: "hidden",
    });
  });

  it("says the sentence in onBrand, weight 600", () => {
    const tree = draw(negative);
    expect(
      tree.text("48 € de plus que le plan ce mois-ci.").style,
    ).toMatchObject({
      color: light.pocket.onBrand,
      fontFamily: "PocketText-SemiBold",
    });
  });

  it("the plain sentence is no TalkBack stop of its own: the figure's label says it (MT-A1)", () => {
    const tree = draw(negative);
    expect(
      tree.text("48 € de plus que le plan ce mois-ci.").props
        .importantForAccessibility,
    ).toBe("no");
  });

  it("a past month not closed, negative, gets the same swipe", () => {
    const tree = draw({
      ...negative,
      sentence: "48 € de plus que le plan en novembre.",
      button: null,
    });
    expect(tree.nodes.some((n) => n.props.svg === "Pattern")).toBe(true);
  });

  it("zero keeps its sentence in brandPencil and draws no hatch", () => {
    const tree = draw({
      ...hero,
      amount: 0,
      text: "0,00 €",
      look: "ink",
      sentence: "Plus rien à dépenser jusqu’au 4 janvier.",
    } as HeroView);
    expect(tree.nodes.some((n) => n.props.svg === "Pattern")).toBe(false);
    expect(
      tree.text("Plus rien à dépenser jusqu’au 4 janvier.").style,
    ).toMatchObject({
      color: light.pocket.brandPencil,
      fontFamily: "PocketText-Regular",
    });
  });
});

// Audit round, Task MM2 (home.md § States _Negative_, § Interactions,
// § Accessibility; audit M1): the sentence names the biggest contributor,
// and that part is a link of its own to Activity filtered on it.
describe("the negative hero's biggest contributor (M1)", () => {
  const light = themeFor("light");
  const lead = "114,35 € de plus que le plan ce mois-ci, ";
  const named = {
    ...hero,
    amount: -11435,
    text: "−114,35 €",
    look: "over",
    summary: null,
    sentence: `${lead}dont 942,50 € hors plan.`,
    button: "move",
    shortfall: 11435,
    contributor: {
      target: "unplanned",
      lead,
      text: "dont 942,50 € hors plan",
      spoken: "dont 942 euros 50 hors plan",
    },
  } as HeroView;

  it("the named part is a link in onBrand, underlined, its own focus stop, opening its target", () => {
    const opened: string[] = [];
    const tree = render(
      <HomeHero
        hero={named}
        month={"2026-12" as MonthKey}
        writeKey="k"
        onDetails={() => {}}
        onMove={() => {}}
        onContributor={(target) => opened.push(target)}
        splashTarget={false}
      />,
    );
    const link = tree.nodes.find((n) => n.props.accessibilityRole === "link");
    if (!link) throw new Error("no link");
    expect(link.text).toBe("dont 942,50 € hors plan");
    expect(link.props.accessibilityLabel).toBe("dont 942 euros 50 hors plan");
    expect(link.style).toMatchObject({
      color: light.pocket.onBrand,
      textDecorationLine: "underline",
    });
    // In the sentence, after its lead and before its full stop.
    expect(tree.parentOf(link).text).toBe(`${lead}.`);
    (link.props.onPress as () => void)();
    expect(opened).toEqual(["unplanned"]);
  });

  it("without a contributor the sentence stays plain", () => {
    const tree = render(
      <HomeHero
        hero={{ ...named, contributor: null, sentence: "48 € de plus." }}
        month={"2026-12" as MonthKey}
        writeKey="k"
        onDetails={() => {}}
        onMove={() => {}}
        splashTarget={false}
      />,
    );
    expect(tree.nodes.some((n) => n.props.accessibilityRole === "link")).toBe(
      false,
    );
    expect(tree.text("48 € de plus.")).toBeTruthy();
  });

  it("widens the thousands separator in the lead and in the named part, the text keeping U+202F", () => {
    const bigLead = `1${NNBSP}114,35 € de plus que le plan ce mois-ci, `;
    const tree = render(
      <HomeHero
        hero={
          {
            ...named,
            sentence: `${bigLead}dont 1${NNBSP}942,50 € hors plan.`,
            contributor: {
              target: "unplanned",
              lead: bigLead,
              text: `dont 1${NNBSP}942,50 € hors plan`,
              spoken: "dont 1942 euros 50 hors plan",
            },
          } as HeroView
        }
        month={"2026-12" as MonthKey}
        writeKey="k"
        onDetails={() => {}}
        onMove={() => {}}
        splashTarget={false}
      />,
    );
    const link = tree.nodes.find((n) => n.props.accessibilityRole === "link");
    if (!link) throw new Error("no link");
    const sentence = tree.parentOf(link);
    const seps = tree.nodes.filter(
      (n) =>
        n.text === NNBSP && (n.parent === sentence.id || n.parent === link.id),
    );
    expect(seps).toHaveLength(2);
    for (const sep of seps) {
      const own = tree.parentOf(sep);
      const size = Number(
        own.style.fontSize ?? sentence.style.fontSize ?? Number.NaN,
      );
      expect(sep.style.letterSpacing).toBeCloseTo(
        separatorSpacing(
          size,
          Number(own.style.letterSpacing ?? sentence.style.letterSpacing ?? 0),
        ),
      );
    }
    // The words read whole around the widened spans.
    expect(sentence.text).toBe("1114,35 € de plus que le plan ce mois-ci, .");
    expect(link.text).toBe("dont 1942,50 € hors plan");
  });
});

// The card's one button at 200 % (home.md § States _Negative_; pocket-
// components § Hero amount: aligned like the sentence, centered on Android).
// When _Prendre sur une autre ligne_ wraps, it stays centered under the
// sentence rather than sitting at the card's start edge.
describe("the hero's text button at font scale 2", () => {
  beforeEach(() => {
    device.fontScale = 2;
  });

  it("sits centered across the card's width", () => {
    const tree = render(
      <HomeHero
        hero={
          {
            ...hero,
            amount: -4800,
            text: "−48,00 €",
            look: "over",
            summary: null,
            sentence: "48 € de plus que le plan ce mois-ci.",
            button: "move",
            shortfall: 4800,
          } as HeroView
        }
        month={"2026-12" as MonthKey}
        writeKey="k"
        onDetails={() => {}}
        onMove={() => {}}
        splashTarget={false}
      />,
    );
    const button = tree.parentOf(
      tree.text("button:Prendre sur une autre ligne"),
    );
    expect(button.style).toMatchObject({ alignSelf: "center" });
    expect(button.style.maxWidth).toBe("100%");
    expect(tree.parentOf(button).style).toMatchObject({
      alignSelf: "stretch",
      alignItems: "center",
    });
  });
});

// 03-typography § Money (audit X3): the hero's thousands separator is
// widened on screen, in the still figure and in the odometer's columns.
describe("the hero's thousands separator", () => {
  const big = { ...hero, amount: 111435, text: `1${NNBSP}114,35 €` };

  it("is widened in the figure, its string unchanged", () => {
    const tree = render(
      <HomeHero
        hero={big as HeroView}
        month={"2026-12" as MonthKey}
        writeKey="k"
        onDetails={() => {}}
        onMove={() => {}}
        splashTarget={false}
      />,
    );
    const seps = tree.nodes.filter((n) => n.text === NNBSP);
    expect(seps.length).toBeGreaterThan(0);
    const figure = tree.parentOf(seps[0] as never);
    expect(seps[0]?.style.letterSpacing).toBeCloseTo(
      separatorSpacing(
        Number(figure.style.fontSize),
        Number(figure.style.letterSpacing ?? 0),
      ),
    );
  });

  it("is widened in the odometer's still column", () => {
    const style = {
      fontFamily: "PocketHero-SemiBold",
      fontSize: 56,
      lineHeight: 64,
      letterSpacing: -0.5,
      color: "#000",
      fontVariant: ["tabular-nums" as const],
    };
    const tree = render(
      <Odometer
        from={`1${NNBSP}114,35 €`}
        to={`1${NNBSP}120,00 €`}
        euroStyle={style}
        centsStyle={{ fontFamily: "x", fontSize: 32, lineHeight: 64 }}
        euroLength={5}
      />,
    );
    const sep = tree.nodes.find((n) => n.text === NNBSP);
    expect(sep?.style.letterSpacing).toBeCloseTo(separatorSpacing(56, -0.5));
  });
});

it("keeps the forecast and the pace separate, including the amount still planned", () => {
  const details: string[] = [];
  const forecast = {
    calculation: "785,65 € disponibles − 277,80 € prévus",
    paceLabel: "En utilisant tout le budget sur 26 jours",
    dayLabel: "par jour",
    weekLabel: "jusqu’à dimanche",
    adjust: false,
  };
  const tree = render(
    <HomeHero
      hero={{
        ...hero,
        label: "Au 4 janvier si tu suis le plan",
        text: "507,85 €",
        amount: 50785,
      }}
      forecast={forecast}
      month={"2026-12" as MonthKey}
      writeKey="k"
      onDetails={(part) => details.push(part)}
      onMove={() => {}}
      splashTarget
    />,
  );
  expect(tree.nodes.map((n) => n.text)).toEqual(
    expect.arrayContaining([
      "Au 4 janvier si tu suis le plan",
      forecast.calculation,
      "Voir le détail",
      forecast.paceLabel,
      forecast.weekLabel,
    ]),
  );
  expect(tree.nodes.some((n) => n.text === "Si tu suis ton plan")).toBe(false);
  expect(
    tree.commonParent(
      tree.text("Voir le détail"),
      tree.text(forecast.calculation),
    ).props.accessibilityLabel,
  ).toBe(hero.spoken);
  for (const spoken of [hero.spoken, hero.summary?.spoken]) {
    const button = tree.nodes.find(
      (n) => n.props.accessibilityLabel === spoken,
    );
    if (!button) throw Error("missing hero button");
    (button.props.onPress as () => void)();
  }
  expect(details).toEqual(["figure", "division"]);
});

it("on returning from a planned purchase announces the changed budget when the forecast stayed flat", async () => {
  const { AccessibilityInfo } = await import("react-native");
  const announce = vi.spyOn(AccessibilityInfo, "announceForAccessibility");
  const draw = (available: string) => (
    <HomeHero
      hero={{
        ...hero,
        summary: { perDay: "30,21 €", week: null, spoken: available },
      }}
      month={"2026-12" as MonthKey}
      forecast={{
        calculation: available,
        paceLabel: "En utilisant tout le budget sur 26 jours",
        weekLabel: "jusqu’à dimanche",
        dayLabel: "par jour",
      }}
      writeKey={available}
      onDetails={() => {}}
      onMove={() => {}}
      splashTarget
    />
  );
  const root = await mount(draw("785 euros 65 à répartir"));
  try {
    focus.active = false;
    await root.rerender(draw("775 euros 65 à répartir"));
    focus.active = true;
    await root.rerender(draw("775 euros 65 à répartir"));
    expect(announce.mock.calls).toEqual([["775 euros 65 à répartir"]]);
  } finally {
    focus.active = true;
    await root.unmount();
    announce.mockRestore();
  }
});

it("shows only the pace caption when there is no money left to divide", () => {
  const details = vi.fn();
  const paceLabel = "Il ne reste rien à dépenser.";
  const tree = render(
    <HomeHero
      hero={{ ...hero, amount: 0, text: "0 €", look: "ink", summary: null }}
      forecast={{
        calculation: "",
        paceLabel,
        dayLabel: "par jour",
        weekLabel: "jusqu’à dimanche",
      }}
      month={"2026-12" as MonthKey}
      writeKey="k"
      onDetails={details}
      onMove={() => {}}
      splashTarget
    />,
  );
  expect(tree.nodes.some((n) => n.text === "par jour")).toBe(false);
  const pace = tree.parentOf(tree.text(paceLabel));
  expect(pace.props.accessibilityLabel).toBe(paceLabel);
  (pace.props.onPress as () => void)();
  expect(details).toHaveBeenCalledWith("division");
});
