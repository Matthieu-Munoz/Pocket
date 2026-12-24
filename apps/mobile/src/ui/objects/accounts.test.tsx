// Tickets, the account path, level cards and filled pockets (home redesign P4).
import {
  type AccountPathView,
  type FilledPocketView,
  type Id,
  type LevelCardView,
  OBJECTS_COPY,
  type PocketAccountRow,
  type TicketChoice,
  type TicketsView,
  type TicketView,
} from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, flatten, render } from "@/test/native-host";
import { choose, drawn, last, motionOff, named, press } from "./testing";

vi.mock("react-native", () => import("./testing").then((m) => m.reactNative));
vi.mock("react-native-reanimated", () =>
  import("./testing").then((m) => m.reanimated()),
);
vi.mock("react-native-svg", () => import("./testing").then((m) => m.svg));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
const menus = vi.hoisted(() => ({ open: [] as string[] }));
vi.mock("../system/OverflowMenu", () => ({
  OverflowMenu: (p: { groups: { label: string }[][] }) => {
    menus.open = p.groups.flat().map((i) => i.label);
    return null;
  },
}));
vi.mock("../system/Button", async () => {
  const { reactNative } = await import("./testing");
  return {
    Button: (props: Record<string, unknown>) => (
      <reactNative.Pressable {...props} accessibilityLabel={props.label} />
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

const { Ticket, Tickets } = await import("./Ticket");
const { AccountPath, stepPath } = await import("./AccountPath");
const { LevelCard, LevelCards } = await import("./LevelCard");
const { FilledPockets } = await import("./FilledPocket");
const { PocketAccountRows } = await import("./PocketAccountRows");
const { SubjectMenuProvider } = await import("../accounts/hold-menu");

beforeEach(() => {
  drawn.length = 0;
  motionOff.current = true;
  device.fontScale = 1;
});

describe("the tickets", () => {
  const VALIDATE: TicketChoice = { kind: "validate", label: "Valider" };
  const EDIT: TicketChoice = { kind: "edit", label: "Modifier" };
  const ticket = (name: string, spoken: string, waits = false) =>
    ({
      id: name,
      name,
      icon: "subscriptions",
      color: "lilas",
      amount: "13,49 €",
      status: waits ? "à valider" : "automatique",
      statusIcon: waits ? "schedule" : "bolt",
      spoken,
      sheet: { choices: waits ? [VALIDATE, EDIT] : [EDIT] },
    }) as unknown as TicketView;
  const netflix = ticket(
    "Netflix",
    "Netflix, 13 euros 49, mardi 15, automatique",
  );
  const rent = ticket("Loyer", "Loyer, 820 euros, samedi 2 janvier", true);
  const view = {
    days: [
      {
        day: "2026-12-15",
        number: "15",
        weekday: "mar.",
        month: null,
        tickets: [netflix, ticket("Prêt", "Prêt, 95 euros, mardi 15")],
      },
      {
        day: "2027-01-02",
        number: "2",
        weekday: "sam.",
        month: "janv.",
        tickets: [rent],
      },
    ],
    count: 3,
    all: "Tout afficher (3)",
    nothing: null,
  } as unknown as TicketsView;

  it("are one button each; the last one opens the months to come", () => {
    const onTicket = vi.fn();
    const onAll = vi.fn();
    render(
      <Tickets
        view={view}
        onTicket={onTicket}
        onChoice={vi.fn()}
        onAll={onAll}
      />,
    );
    expect(named(netflix.spoken).accessibilityRole).toBe("button");
    press(named(netflix.spoken));
    expect(onTicket).toHaveBeenCalledWith(netflix);
    press(named(OBJECTS_COPY.allMonths));
    expect(onAll).toHaveBeenCalledOnce();
  });

  it("one that waits has Valider in TalkBack's menu, an automatic one nothing", () => {
    const onTicket = vi.fn();
    const onChoice = vi.fn();
    render(
      <Tickets
        view={view}
        onTicket={onTicket}
        onChoice={onChoice}
        onAll={vi.fn()}
      />,
    );
    expect(named(netflix.spoken).accessibilityActions).toBeUndefined();
    expect(named(rent.spoken).accessibilityActions).toHaveLength(1);
    choose(named(rent.spoken), "Valider");
    expect(onChoice).toHaveBeenCalledExactlyOnceWith(rent, VALIDATE);
    expect(onTicket).not.toHaveBeenCalled();
  });

  it("takes any small word under its day and a reason in place of its status (RA-04)", () => {
    const onPress = vi.fn();
    const tree = render(
      <Ticket
        view={{
          name: "Assurance auto",
          icon: "directions_car",
          color: "abricot",
          amount: "1\u202f180\u00a0€",
          spoken: "Assurance auto, 1180 euros, le 20 mars, hausse annuelle",
        }}
        date={{ number: "20", small: "mars" }}
        reason="hausse annuelle"
        onPress={onPress}
        onChoice={vi.fn()}
      />,
    );
    expect(tree.text("20")).toBeDefined();
    expect(tree.text("mars")).toBeDefined();
    expect(tree.text("hausse annuelle")).toBeDefined();
    expect(tree.nodes.some((n) => /automatique|à valider/.test(n.text))).toBe(
      false,
    );
    const button = named(/^Assurance auto/);
    expect(button.accessibilityActions).toBeUndefined();
    press(button);
    expect(onPress).toHaveBeenCalledOnce();
  });

  it("write a day once, and the month when it is another", () => {
    const tree = render(
      <Tickets
        view={view}
        onTicket={vi.fn()}
        onChoice={vi.fn()}
        onAll={vi.fn()}
      />,
    );
    expect(tree.nodes.filter((n) => n.text === "15")).toHaveLength(1);
    expect(tree.text("janv.")).toBeDefined();
    expect(tree.text("13,49 €").style.fontFamily).toBe(
      "PocketNum-PencilSemiBold",
    );
  });

  it("with nothing left, say so over the last one alone", () => {
    const nothing = "Plus rien à venir avant le 4 janvier";
    const tree = render(
      <Tickets
        view={{ ...view, days: [], nothing }}
        onTicket={vi.fn()}
        onChoice={vi.fn()}
        onAll={vi.fn()}
      />,
    );
    expect(tree.text(nothing)).toBeDefined();
    expect(drawn.filter((d) => d.type === "Pressable")).toHaveLength(1);
  });
});

describe("the account path", () => {
  const view = {
    id: "cc",
    name: "Compte courant",
    icon: "account_balance",
    planned: "1 253,60 €",
    from: "aujourd’hui",
    to: "4 janv.",
    belowZero: null,
    spoken: "Compte courant, 1 253 euros 60 prévus au 4 janvier",
    points: [
      { day: "2026-12-10", balance: 100000, real: true, items: [], undated: 0 },
      { day: "2026-12-11", balance: 50000, real: false, items: [], undated: 0 },
      { day: "2026-12-12", balance: -2000, real: false, items: [], undated: 0 },
    ],
  } as unknown as AccountPathView;
  const laid = async (props: Record<string, unknown> = {}) => {
    const root = await mount(
      <AccountPath view={view} onPress={vi.fn()} {...props} />,
    );
    await live(() =>
      (named(view.spoken).onLayout as (e: unknown) => void)({
        nativeEvent: { layout: { width: 300, height: 176 } },
      }),
    );
    return root;
  };

  it("goes by steps, across then down", () => {
    expect(
      stepPath([
        { x: 0, y: 6 },
        { x: 10, y: 20 },
      ]),
    ).toBe("M0 6H10V20");
  });

  it("is one button, its drawing hidden, with no day to read", async () => {
    const root = await laid();
    const line = last((p) => p.testID === "path-line");
    expect(line.importantForAccessibility).toBe("no-hide-descendants");
    expect(line.pointerEvents).toBe("none");
    expect(drawn.filter((d) => d.type === "Line").length).toBeGreaterThan(0);
    await root.unmount();
  });

  it("dots its zero line and says 0 €, as web (FX-11, D16.12)", async () => {
    const root = await laid();
    const zero = last((p) => Array.isArray(p.strokeDasharray));
    expect(zero).toMatchObject({
      strokeDasharray: [1, 4],
      strokeWidth: 1.5,
      strokeLinecap: "round",
    });
    const label = last((p) => p.testID === "path-zero-label");
    // The path starts above zero: the words go under the line.
    expect(flatten(label.style).top).toBe(zero.y1);
    await root.unmount();
  });

  it("says Sous zéro in ink at the detail size, medium, as web (FH-08)", () => {
    const tree = render(
      <AccountPath
        view={{ ...view, belowZero: "Sous zéro le 12 décembre" }}
        onPress={vi.fn()}
      />,
    );
    const below = tree.nodes.find((n) => n.text === "Sous zéro le 12 décembre");
    expect(below?.style.fontSize).toBe(14);
    expect(below?.style.fontFamily).toMatch(/Medium/);
  });

  it("reads the day under the finger for who asks", async () => {
    const onReadDay = vi.fn();
    const root = await laid({ onReadDay });
    const line = last((p) => p.testID === "path-line");
    (line.onTouchStart as (e: unknown) => void)({
      nativeEvent: { locationX: 140 },
    });
    expect(onReadDay).toHaveBeenCalledWith("2026-12-11");
    await root.unmount();
  });
});

describe("the account rows in the pocket", () => {
  const row = {
    id: "cash" as Id,
    name: "Espèces",
    icon: "payments",
    today: "40 €",
    planned: null,
    until: null,
    spoken: "Espèces, 40 euros aujourd’hui",
  } as unknown as PocketAccountRow;

  it("a hold opens the account's own menu, a press its sheet (AC-18)", async () => {
    const onAccount = vi.fn();
    const items = vi.fn(() => [[{ label: "Virement", onPress: () => {} }]]);
    const root = await mount(
      <SubjectMenuProvider value={items}>
        <PocketAccountRows rows={[row]} note={null} onAccount={onAccount} />
      </SubjectMenuProvider>,
    );
    await live(() => (named(row.spoken).onLongPress as () => void)());
    expect(items).toHaveBeenLastCalledWith({ kind: "account", id: "cash" });
    expect(menus.open).toEqual(["Virement"]);
    await live(() => choose(named(row.spoken), "Plus d’actions"));
    expect(items).toHaveBeenCalledTimes(2);
    expect(onAccount).not.toHaveBeenCalled();
    press(named(row.spoken));
    expect(onAccount).toHaveBeenCalledExactlyOnceWith("cash");
    await root.unmount();
  });

  it("without menus, there is nothing to hold", () => {
    render(<PocketAccountRows rows={[row]} note={null} onAccount={vi.fn()} />);
    expect(named(row.spoken).onLongPress).toBeUndefined();
    expect(named(row.spoken).accessibilityActions).toBeUndefined();
  });
});

describe("the level cards", () => {
  const card = {
    id: "tr" as Id,
    name: "Titres-resto",
    icon: "restaurant",
    color: "menthe",
    planned: "52,80 €",
    until: "au 30 déc.",
    level: 0.37,
    below: false,
    wide: false,
    spoken: "Titres-resto, 52 euros 80 prévus au 30 décembre",
  } satisfies LevelCardView;
  /** The place `LevelCards` gives the card, which fills it. */
  const basis = () =>
    drawn
      .map((d) => flatten(d.props.style).flexBasis)
      .filter((b) => b !== undefined)
      .at(-1);

  it("are buttons, two a row, one from 130 % text", () => {
    const onCard = vi.fn();
    const tree = render(<LevelCards cards={[card]} onCard={onCard} />);
    expect(basis()).toBe("40%");
    press(named(card.spoken));
    expect(onCard).toHaveBeenCalledWith("tr");
    expect(tree.text("au 30 déc.")).toBeDefined();
    device.fontScale = 1.3;
    render(<LevelCards cards={[card]} onCard={onCard} />);
    expect(basis()).toBe("100%");
  });

  it("below zero has the hatch, not a level", () => {
    render(
      <LevelCards
        cards={[{ ...card, level: null, below: true }]}
        onCard={vi.fn()}
      />,
    );
    expect(drawn.some((d) => d.type === "Pattern")).toBe(true);
  });
});

describe("the filled pockets", () => {
  const pot = {
    id: "v" as Id,
    name: "Voyage",
    icon: "flight",
    color: "mimosa",
    amount: "1 800 €",
    goal: "sur 3 000 €",
    level: 0.6,
    spoken: "Voyage, 1 800 euros sur 3 000 euros",
  } satisfies FilledPocketView;
  const pots = (view: FilledPocketView = pot, lids?: boolean) =>
    render(
      <FilledPockets
        pots={[view]}
        all="Toutes les poches (9)"
        onPot={vi.fn()}
        onAll={vi.fn()}
        lids={lids}
      />,
    );

  it("are buttons, three a row, two from 160 % text", () => {
    const width = () => pots().nodes.find((n) => n.style.width)?.style.width;
    expect(width()).toBe(`${100 / 3}%`);
    device.fontScale = 1.6;
    expect(width()).toBe("50%");
    expect(named(pot.spoken).accessibilityRole).toBe("button");
    expect(named("Toutes les poches (9)")).toBeDefined();
  });

  it("the later level and the lid are off unless asked for", () => {
    const dashed = () =>
      drawn.some((d) => d.type === "Path" && d.props.strokeDasharray);
    const lid = () =>
      drawn.some((d) =>
        JSON.stringify(flatten(d.props.style).transform ?? null).includes(
          "-2deg",
        ),
      );
    pots({ ...pot, level: 1 });
    expect(dashed()).toBe(false);
    expect(lid()).toBe(false);
    pots({ ...pot, level: 1, laterLevel: 0.2 }, true);
    expect(dashed()).toBe(true);
    expect(lid()).toBe(true);
  });
});

describe("first-line icons (FH-10)", () => {
  it("sets a level card's icon on its name's first line", () => {
    const tree = render(
      <LevelCard
        view={
          {
            id: "tr",
            name: "Carte titres-restaurant (Swile+)",
            icon: "restaurant",
            color: "menthe",
            planned: "52,80 €",
            until: null,
            level: 0.4,
            below: false,
            wide: false,
            spoken: "Carte titres-restaurant",
          } as never
        }
        onPress={vi.fn()}
      />,
    );
    const icon = tree.nodes.find((n) => n.props.testID === "level-card-icon");
    expect(icon?.style.height).toBe(20);
    expect(tree.parentOf(icon as never).style.alignItems).toBe("flex-start");
  });
});
