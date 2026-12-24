// The insides of the objects' sheets (home redesign P6).
import type {
  AccountSheetView,
  IsoDate,
  PaceView,
  PurchaseView,
  RestBreakdown,
  TicketView,
} from "@pocket/shared";
import { formatMoney, OBJECTS_COPY } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, render } from "@/test/native-host";
import { drawn, motionOff, named, press } from "./testing";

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
      <reactNative.Pressable {...props} accessibilityLabel={props.label} />
    ),
  };
});
const entry = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
vi.mock("./AmountEntry", () => ({
  AmountEntry: (props: Record<string, unknown>) => {
    entry.props = props;
    return null;
  },
}));
vi.mock("./ChoiceStrip", () => ({
  ChoiceStrip: ({ onChange }: { onChange: (v: string) => void }) => {
    chosen.change = onChange;
    return null;
  },
}));
const chosen = vi.hoisted(() => ({ change: (_: string) => {} }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const {
  AccountBody,
  PaceBody,
  PaymentBody,
  PurchaseActions,
  PurchaseBody,
  RestBody,
} = await import("./SheetRows");

beforeEach(() => {
  drawn.length = 0;
  motionOff.current = true;
  device.fontScale = 1;
});

const line = (label: string, text: string, planned = false) => ({
  id: label,
  label,
  text,
  amount: 0,
  planned,
  spoken: `${label}, ${text}.`,
  lineId: null,
});

describe("an account's sheet", () => {
  const view: AccountSheetView = {
    title: "Compte courant",
    rows: [
      line("Aujourd’hui", "1 482,35 €"),
      line("Électricité", "−68 €", true),
      line("Prévu au 4 janvier", "1 253,60 €", true),
    ],
    belowZero: "Sous zéro le 28 décembre",
  };

  it("the start and the end are big, what is planned in pencil", () => {
    const onOperations = vi.fn();
    const tree = render(
      <AccountBody view={view} onOperations={onOperations} />,
    );
    const look = (text: string) => {
      const { fontSize, fontFamily } = tree.text(text).style;
      return [fontSize, fontFamily];
    };
    expect(look("−68 €")).toEqual([16, "PocketNum-Pencil"]);
    expect(named("Aujourd’hui, 1 482,35 €.").accessible).toBe(true);
    const big = tree.nodes.filter((n) => n.style.fontSize === 22);
    expect(big.map((n) => n.style.fontFamily)).toEqual([
      "PocketNum-Black",
      "PocketNum-PencilBlack",
    ]);
    expect(tree.text("Sous zéro le 28 décembre")).toBeDefined();
    press(named(OBJECTS_COPY.operations));
    expect(onOperations).toHaveBeenCalledOnce();
  });

  it("a payment that has a sheet opens it, the others only say (TD-39)", () => {
    const show = vi.fn();
    const at = (opens?: (id: string) => (() => void) | undefined) => {
      drawn.length = 0;
      return render(
        <AccountBody view={view} opens={opens} onOperations={vi.fn()} />,
      );
    };
    const rest = at().text("Électricité").style;
    const tree = at((id) =>
      id === "Électricité" ? () => show(id) : undefined,
    );
    const row = named("Électricité, −68 €.");
    expect(row.accessibilityRole).toBe("button");
    press(row);
    expect(show).toHaveBeenCalledExactlyOnceWith("Électricité");
    // At rest it is the row it was.
    expect(tree.text("Électricité").style).toEqual(rest);
    expect(named("Aujourd’hui, 1 482,35 €.").onPress).toBeUndefined();
  });
});

describe("where the figure comes from", () => {
  const view: RestBreakdown = {
    title: "D’où vient ton reste",
    rows: [
      {
        ...line("Hors plan", "−42,50 €"),
        key: "unplanned",
        details: [line("Quincaillerie", "−21,10 €")],
      },
    ],
    total: line("Reste à dépenser", "507,85 €"),
    note: "Un achat prévu ne le fait pas bouger.",
  };

  it("each row opens on its details; the total closes it", async () => {
    const root = await mount(<RestBody view={view} />);
    const row = () => named("Hors plan, −42,50 €.");
    expect(row().accessibilityState).toEqual({ expanded: false });
    await live(() => press(row()));
    expect(row().accessibilityState).toEqual({ expanded: true });
    expect(named("Quincaillerie, −21,10 €.")).toBeDefined();
    expect(named("Reste à dépenser, 507,85 €.").accessible).toBe(true);
    await root.unmount();
  });
});

describe("a detail of the figure", () => {
  const detail = (label: string, over: object) => ({
    ...line(label, "−21,10 €"),
    ...over,
  });
  it("opens its line or its operation, and one with neither only says (TD-22)", async () => {
    const onDetail = vi.fn();
    const details = [
      detail("Quincaillerie", { transactionId: "tx" }),
      detail("Sorties", { lineId: "line" }),
      detail("Le reste", {}),
    ];
    const view = {
      title: "D’où vient ton reste",
      rows: [{ ...line("Hors plan", "−42,50 €"), key: "unplanned", details }],
      total: line("Reste à dépenser", "507,85 €"),
      note: "",
    } as unknown as RestBreakdown;
    const root = await mount(<RestBody view={view} onDetail={onDetail} />);
    await live(() => press(named("Hors plan, −42,50 €.")));
    await live(() => press(named("Quincaillerie, −21,10 €.")));
    expect(onDetail).toHaveBeenLastCalledWith(details[0]);
    await live(() => press(named("Sorties, −21,10 €.")));
    expect(onDetail).toHaveBeenLastCalledWith(details[1]);
    expect(named("Le reste, −21,10 €.").onPress).toBeUndefined();
    await root.unmount();
  });
});

describe("the pace's sheet", () => {
  const pace = {
    day: "19,53 €",
    week: null,
    dayLabel: "Par jour, pendant 26 jours",
    weekLabel: null,
    rows: [
      {
        rate: 0,
        label: "à 0 €",
        left: 50785,
        text: "507,85 €",
        level: 1,
        spoken: "à 0 euro, 507 euros 85",
      },
    ],
    spoken: "",
    spokenPlain: "",
  } satisfies PaceView;

  it("says each bar, which goes under its words from 130 % text", () => {
    const tree = render(<PaceBody pace={pace} end={"2027-01-04" as IsoDate} />);
    expect(tree.text("Il te resterait le 4 janvier")).toBeDefined();
    expect(named("à 0 euro, 507 euros 85").accessible).toBe(true);
    const order = () => {
      device.fontScale = 1.3;
      const large = render(
        <PaceBody pace={pace} end={"2027-01-04" as IsoDate} />,
      );
      const row = large.nodes.filter(
        (n) => n.parent === large.parentOf(large.text("à 0 €")).id,
      );
      return row.map((n) => n.style.flexBasis);
    };
    expect(order()).toEqual([undefined, undefined, "100%"]);
  });
});

describe("a payment's sheet", () => {
  it("offers its choices, the first one first", () => {
    const onChoice = vi.fn();
    const choices = [
      { kind: "validate" as const, label: "Valider" },
      { kind: "skip" as const, label: "Pas ce mois-ci" },
    ];
    const tree = render(
      <PaymentBody
        ticket={
          {
            amount: "68 €",
            status: "à valider",
            statusIcon: "schedule",
            sheet: {
              title: "Électricité",
              day: "jeudi 10",
              account: null,
              choices,
            },
          } as unknown as TicketView
        }
        onChoice={onChoice}
      />,
    );
    expect(tree.text("à valider")).toBeDefined();
    expect(named("Valider").variant).toBe("tonal");
    press(named("Pas ce mois-ci"));
    expect(onChoice).toHaveBeenCalledWith(choices[1]);
  });

  it("an automatic one: this month alone comes first (WB-66)", () => {
    const onChoice = vi.fn();
    render(
      <PaymentBody
        ticket={
          {
            amount: "13,49 €",
            status: "automatique",
            sheet: {
              title: "Netflix",
              day: "mardi 15",
              account: null,
              choices: [
                { kind: "edit", label: "Modifier" },
                { kind: "skip", label: "Pas ce mois-ci" },
              ],
            },
          } as unknown as TicketView
        }
        onChoice={onChoice}
      />,
    );
    const first = named("Changer pour ce mois seulement");
    expect(first.variant).toBe("tonal");
    press(first);
    expect(onChoice.mock.calls[0]?.[0].kind).toBe("thisMonth");
    expect(named("Modifier").variant).toBe("text");
  });
});

describe("testing a purchase", () => {
  const view: PurchaseView = {
    choices: [
      { when: "now", label: "Maintenant", selected: true },
      { when: "three", label: "En 3 fois", selected: false },
      { when: "next", label: "En janvier", selected: false },
    ],
    verdict: "Oui, ça passe.",
    ok: true,
    ready: true,
    months: [
      {
        label: "Décembre",
        left: "−42,15 €",
        width: 1,
        level: 0,
        short: true,
        spoken: "Décembre, moins 42 euros 15 prévus",
      },
    ],
    canBeBought: true,
  };

  it("answers, hatches a month that falls short, and changes when", () => {
    const onWhen = vi.fn();
    const tree = render(<PurchaseBody view={view} text="10" onWhen={onWhen} />);
    expect(tree.text("Oui, ça passe.").props.accessibilityLiveRegion).toBe(
      "polite",
    );
    expect(drawn.some((d) => d.type === "Pattern")).toBe(true);
    chosen.change("three");
    expect(onWhen).toHaveBeenCalledWith("three");
  });

  // −2 492,15 € wrapped its € under the figure at 1.0 (wave V): the
  // column has a floor, not a width, and never gives up its room.
  it.each([1, 2])(
    "keeps an amount of 1 000 € and more on one line at %s×",
    (scale) => {
      device.fontScale = scale;
      const left = formatMoney(-249215);
      const tree = render(
        <PurchaseBody
          view={{ ...view, months: [{ ...view.months[0], left } as never] }}
          text="3000"
          onWhen={vi.fn()}
        />,
      );
      const amount = tree.text(left);
      expect(amount.style.width).toBeUndefined();
      expect(amount.style.flexShrink).toBe(0);
      if (scale === 1) expect(amount.style.minWidth).toBe(86);
      device.fontScale = 1;
    },
  );

  it("without a price, its question is in pencil", () => {
    const tree = render(
      <PurchaseBody
        view={{ ...view, ready: false, verdict: "Combien ?" }}
        text=""
        onWhen={vi.fn()}
      />,
    );
    expect(tree.text("Combien ?").style.fontSize).toBe(16);
  });

  it("ends on one primary button; already bought only for now", () => {
    const actions = (v: PurchaseView) =>
      render(<PurchaseActions view={v} onAdd={vi.fn()} onBought={vi.fn()} />);
    actions({ ...view, ready: false });
    expect(named(OBJECTS_COPY.addToPlan)).toMatchObject({
      variant: "primary",
      object: true,
      disabled: true,
    });
    expect(named(OBJECTS_COPY.alreadyBought).variant).toBe("text");
    drawn.length = 0;
    actions({ ...view, canBeBought: false });
    expect(() => named(OBJECTS_COPY.alreadyBought)).toThrow();
  });
});
