import {
  type ComptesPot,
  type ComptesView,
  comptesRead,
  type Id,
  type MonthKey,
  newId,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { size } from "@pocket/tokens";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  device,
  flatten,
  type HostNode,
  render,
  shown,
  type Tree,
} from "@/test/native-host";
import { type ComptesBar, ComptesSections } from "./ComptesSections";
import { type SubjectMenu, SubjectMenuProvider } from "./hold-menu";

type Button = {
  label?: string;
  accessibilityLabel?: string;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityActions?: { name: string; label: string }[];
  onAccessibilityAction?: (e: { nativeEvent: { actionName: string } }) => void;
  children?: ReactNode;
};
type Menu = {
  open: boolean;
  groups: (Button & { danger?: boolean })[][];
  onClose: () => void;
};
type Choices = {
  value: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
};
const ui = vi.hoisted(() => {
  const buttons = new Map<string, Button>();
  const button = (props: Button) => {
    buttons.set(props.accessibilityLabel ?? props.label ?? "", props);
    return props.children;
  };
  return {
    buttons,
    button,
    choices: null as Choices | null,
    menu: null as Menu | null,
    result: "",
    layout: null as
      | ((e: { nativeEvent: { layout: { height: number } } }) => void)
      | null,
    haptic: vi.fn(),
    account: vi.fn(),
    pot: vi.fn(),
    activity: vi.fn(),
    chosen: vi.fn(),
    line: vi.fn(),
    toggle: vi.fn(),
    sheet: vi.fn(),
    create: vi.fn(),
    keep: vi.fn(),
  };
});
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("../system/haptics", () => ({ haptic: ui.haptic }));
vi.mock("react-native", async () => {
  const { flatten, reactNative } = await import("@/test/native-host");
  return {
    ...reactNative,
    View: (p: Parameters<typeof reactNative.View>[0]) => {
      if (p.accessibilityLiveRegion === "polite")
        ui.result = String(p.accessibilityLabel);
      // The last row's values: what it measures.
      if (p.onLayout && flatten(p.style).flexDirection === "row")
        ui.layout = p.onLayout as typeof ui.layout;
      return <reactNative.View {...p} />;
    },
  };
});
vi.mock("react-native-svg", () => ({ default: () => null, Path: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/RingPressable", () => ({ RingPressable: ui.button }));
vi.mock("../system/Button", () => ({ Button: ui.button }));
vi.mock("../system/IconButton", () => ({ IconButton: ui.button }));
vi.mock("../system/SegmentedButtons", () => ({
  SegmentedButtons: (p: Choices) => {
    ui.choices = p;
    return null;
  },
}));
vi.mock("../system/OverflowMenu", () => ({
  OverflowMenu: (p: Menu) => {
    ui.menu = p;
    return null;
  },
}));
vi.mock("./routes", () => ({
  openAccount: ui.account,
  openPot: ui.pot,
  openLineEditor: ui.line,
  openActivityHistory: ui.activity,
}));

const view = comptesRead(stateFromWorld(W), W.today);
const { pretAuto: car, pretEtudiant: student, livretA: bank } = X.accounts;
const first = view.savings.accounts[0];
if (!first) throw Error("missing savings");
const pot = first.pots[0];
if (!pot) throw Error("missing pot");
/** Each row's menu says whose it is. */
const items: SubjectMenu = ({ kind, id }) => [
  [{ label: `${kind} ${id}`, onPress: ui.chosen }],
];
const bars: ComptesBar[] = [];
const pots: ComptesPot[] = [];
function sections(
  openLoan: Id | null = null,
  state: ComptesView = view,
  focusLoan?: Id,
  keepMounted?: Id,
) {
  bars.length = 0;
  pots.length = 0;
  return (
    <SubjectMenuProvider value={items}>
      <ComptesSections
        view={state}
        openLoan={openLoan}
        focusLoan={focusLoan}
        onToggleLoan={ui.toggle}
        onCreatePot={ui.create}
        onKeepPayment={ui.keep}
        keeping={false}
        onSheet={ui.sheet}
        renderBar={(bar) => {
          bars.push(bar);
          return bar.open || keepMounted === bar.row.id ? bar.children : null;
        }}
        renderPot={(p) => {
          pots.push(p);
          return null;
        }}
      />
    </SubjectMenuProvider>
  );
}
function press(label: string) {
  const button = ui.buttons.get(label);
  if (!button) throw Error(`Missing ${label} in ${[...ui.buttons.keys()]}`);
  button.onPress();
}
beforeEach(() => {
  vi.clearAllMocks();
  ui.buttons.clear();
  ui.choices = null;
  ui.menu = null;
  ui.result = "";
  device.width = 390;
  device.fontScale = 1;
});

it("shows both exact totals once, opens the single account from the heading and dates each loan through the shared bar", () => {
  const tree = render(sections());
  expect(tree.nodes.filter((n) => n.text === shown("6 200 €"))).toHaveLength(1);
  expect(tree.nodes.filter((n) => n.text === shown("4 475 €"))).toHaveLength(1);
  expect(pots.map((p) => p.id)).toEqual(first.pots.map((p) => p.id));
  expect(bars.map((b) => b.row)).toEqual(view.debts?.rows);
  expect(bars.every((b) => !b.open)).toBe(true);
  press(`Épargne, ${first.spoken}`);
  expect(ui.account).toHaveBeenCalledWith(bank);
  press(pot.spoken);
  expect(ui.pot).toHaveBeenCalledWith(pot.id);
  press("Répartir");
  expect(ui.sheet).toHaveBeenCalledWith({ kind: "allocate", id: bank });
  bars[0]?.onToggle();
  expect(ui.toggle).toHaveBeenCalledWith(car);
});

it.each([
  [1, 3],
  [1.3, 2],
  [2, 1],
])("keeps every pot, in order, at font scale %s", (scale, count) => {
  device.fontScale = scale;
  const many = Array.from({ length: 7 }, (_, i) => ({
    ...pot,
    id: newId(),
    name: `Voyage ${i}`,
  }));
  const state = {
    ...view,
    savings: { ...view.savings, accounts: [{ ...first, pots: many }] },
  };
  const tree = render(sections(null, state));
  expect(pots).toEqual(many);
  const a = tree.text("Voyage 0");
  if (count > 1)
    expect(
      tree.commonParent(a, tree.text("Voyage 1")).style.flexDirection,
    ).toBe("row");
  expect(
    tree.commonParent(a, tree.text(`Voyage ${count}`)).style.flexDirection,
  ).not.toBe("row");
  // The name wraps whole, never cut (FY-01).
  expect(a.props.numberOfLines).toBeUndefined();
  if (count > 1)
    expect(a.style).toMatchObject({
      minHeight: 40 * scale,
      textAlignVertical: "bottom",
    });
});

it("keeps the empty state attached to the right account and excludes overspent pots from Répartir", () => {
  const other = {
    ...first,
    id: newId(),
    name: "Autre",
    spoken: "Autre compte",
    pots: [],
    allocate: false,
  };
  const over = {
    ...first,
    allocate: false,
    loose: -100,
    looseText: "Les poches dépassent le solde de 1 €.",
  };
  const tree = render(
    sections(null, {
      ...view,
      savings: { ...view.savings, accounts: [over, other] },
    }),
  );
  tree.text(over.looseText);
  expect(ui.buttons.has("Répartir")).toBe(false);
  press(other.spoken);
  expect(ui.account).toHaveBeenCalledWith(other.id);
  press("Créer une poche");
  expect(ui.create).toHaveBeenCalledWith(other.id);
});

it("keeps Épargne without a zero total and omits Prêts when starting", () => {
  const tree = render(
    sections(null, {
      ...view,
      savings: {
        accounts: [],
        total: { text: "0 €", amount: 0, spoken: "0 euro" },
      },
      debts: null,
    }),
  );
  tree.text("Épargne");
  tree.text("Mets de côté, projet par projet.");
  expect(tree.nodes.some((n) => n.text === "Prêts" || n.text === "0 €")).toBe(
    false,
  );
  expect(bars).toHaveLength(0);
  press("Créer une poche");
  expect(ui.create).toHaveBeenCalledWith(undefined);
});

it("passes the deep link to one bar and only shows the interest note for an active trial", async () => {
  const app = await mount(sections(car, view, car));
  expect(bars.filter((b) => b.focus && b.open).map((b) => b.row.id)).toEqual([
    car,
  ]);
  expect(ui.choices?.options.map((o) => o.label)).toEqual([
    "216 €",
    "266 €",
    "316 €",
  ]);
  expect(ui.result).toBe("Fini en mars 2028");
  const option = ui.choices?.options[1];
  if (!option) throw Error("missing trial");
  await live(() => ui.choices?.onChange(option.value));
  expect(ui.result).toBe(
    "Fini vers janvier 2028, 2 mois plus tôt. Calcul sans les intérêts",
  );
  expect(ui.sheet).not.toHaveBeenCalled();
  await app.rerender(sections(student));
  expect(bars.filter((b) => b.open).map((b) => b.row.id)).toEqual([student]);
  await app.rerender(sections(car));
  expect(ui.result).toBe("Fini en mars 2028");
  await app.unmount();
});

it("links payments and opens the loan's own menu (AC-18)", async () => {
  const app = await mount(sections(car));
  press("Corriger le reste");
  expect(ui.sheet).toHaveBeenCalledWith({ kind: "correct", id: car });
  press("Paiements");
  expect(ui.activity).toHaveBeenCalledWith({
    kind: "line",
    id: X.lines.pretAuto,
  });
  await live(() => press("Plus d’actions pour Prêt auto"));
  expect(ui.menu?.open).toBe(true);
  expect(ui.menu?.groups).toEqual(items({ kind: "loan", id: car }));
  await app.unmount();
});

it("includes a split purchase in the total without a correction, trial or destructive menu", () => {
  const state = comptesRead(
    stateFromWorld({ ...W, baselineExcludes: [] }),
    W.today,
  );
  const tree = render(sections(X.lines.ordinateur, state));
  tree.text("5 075 €");
  tree.text("2 paiements sur 4");
  expect(ui.choices).toBeNull();
  expect(ui.menu).toBeNull();
  expect(ui.buttons.has("Corriger le reste")).toBe(false);
  press("Voir la ligne");
  expect(ui.line).toHaveBeenCalledWith(X.lines.ordinateur);
});

it("resets a trial when the shared bar keeps its measuring content mounted through a close", async () => {
  const app = await mount(sections(car, view, undefined, car));
  const price = ui.choices?.options[2];
  if (!price) throw Error("missing loan price");
  await live(() => ui.choices?.onChange(price.value));
  expect(ui.result).toContain("4 mois plus tôt");
  await app.rerender(sections(null, view, undefined, car));
  await app.rerender(sections(car, view, undefined, car));
  expect(ui.result).toBe("Fini en mars 2028");
  await app.unmount();
});

it("drops a trial and its note after sync removes the linked payment line", async () => {
  const app = await mount(sections(car));
  const option = ui.choices?.options[1];
  if (!option) throw Error("missing loan price");
  await live(() => ui.choices?.onChange(option.value));
  const next = comptesRead(
    stateFromWorld({
      ...W,
      lines: W.lines.filter((l) => l.id !== X.lines.pretAuto),
    }),
    W.today,
  );
  ui.choices = null;
  ui.result = "";
  ui.buttons.clear();
  await app.rerender(sections(car, next));
  expect(ui.choices).toBeNull();
  expect(ui.result).toBe("");
  expect(ui.buttons.has("Paiements")).toBe(false);
  expect(bars.find((b) => b.row.id === car)?.row.level).toBeNull();
  await app.unmount();
});

it("leaves a paid debt to the shared bar without a trial", () => {
  const paid = comptesRead(
    stateFromWorld({
      ...W,
      accounts: W.accounts.map((a) =>
        a.id === car ? { ...a, startingBalance: 21600 } : a,
      ),
    }),
    W.today,
  );
  render(sections(car, paid));
  expect(bars.find((b) => b.row.id === car)?.row).toMatchObject({
    level: 1,
    endLabel: "remboursé",
  });
  expect(ui.choices).toBeNull();
  expect(ui.result).toBe("");
});

it("renders a plan discrepancy once, alongside the computed payoff", () => {
  const state = comptesRead(
    stateFromWorld({
      ...W,
      lines: W.lines.map((l) =>
        l.id === X.lines.pretAuto
          ? { ...l, endMonth: "2028-05" as MonthKey }
          : l,
      ),
    }),
    W.today,
  );
  const tree = render(sections(car, state));
  expect(
    tree.nodes.filter(
      (n) => n.text === "Dans ton plan, il s’arrête en mai 2028.",
    ),
  ).toHaveLength(1);
  expect(ui.result).toBe("Fini en mars 2028");
});

/** A total's row, around the two views it fades in (`CrossFade`). */
const headingOf = (tree: Tree, total: HostNode) =>
  tree.parentOf(tree.parentOf(tree.parentOf(total)));

it("sets the Épargne chevron on the total's line, both centred in a touch target (AM12)", () => {
  const tree = render(sections());
  const total = tree.nodes.find((n) => n.text === shown("6\u202F200\u00A0€"));
  if (!total) throw Error("no total");
  const chevron = tree.nodes.find((n) => n.props.testID === "heading-chevron");
  if (!chevron) throw Error("no chevron");
  expect(chevron.style).toMatchObject({
    height: size.touchTarget,
    justifyContent: "center",
  });
  // The link (its pressable) is the row that holds both.
  const link = ui.buttons.get(`Épargne, ${first.spoken}`) as unknown as {
    style: object;
  };
  expect(link.style).toMatchObject({
    flexDirection: "row",
    alignItems: "center",
  });
  // The heading's wrapped lines sit in the middle of its 48 dp, not on top.
  expect(headingOf(tree, total).style.alignContent).toBe("center");
});

it("keeps the stacked heading at the start at large text (AM12)", () => {
  device.fontScale = 2;
  const tree = render(sections());
  const total = tree.nodes.find((n) => n.text === shown("6\u202F200\u00A0€"));
  if (!total) throw Error("no total");
  // A wrapping column would centre its one line across the row.
  expect(headingOf(tree, total).style).toMatchObject({
    flexDirection: "column",
    alignContent: "flex-start",
  });
});

it("centres a two-line account name's amount on the block, as its icon and chevron (FV-11)", () => {
  const long = "Livret développement durable";
  const two: ComptesView = {
    ...view,
    savings: {
      ...view.savings,
      accounts: [first, { ...first, id: "ldd" as Id, name: long }],
    },
  };
  const tree = render(sections(null, two));
  const name = tree.nodes.find((n) => n.type === "Text" && n.text === long);
  const values = tree.nodes.find((n) => n.id === name?.parent);
  expect(values?.style).toMatchObject({
    flexDirection: "row",
    alignItems: "center",
  });
});

it("gives a two-line account name 12 over and under, 16 to the dashed pot (FX-03)", async () => {
  const bare = { ...first, pots: [], loose: 0 as typeof first.loose };
  const two: ComptesView = {
    ...view,
    savings: {
      ...view.savings,
      accounts: [bare, { ...bare, id: "ldd" as Id, spoken: "LDDS" }],
    },
  };
  const root = await mount(sections(null, two));
  const row = () =>
    flatten((ui.buttons.get("LDDS") as { style?: unknown } | undefined)?.style);
  const laidOut = (height: number) =>
    live(() => ui.layout?.({ nativeEvent: { layout: { height } } }));
  // One line of 24 stays the 48dp row.
  await laidOut(24);
  expect(row()).toMatchObject({ minHeight: 48, paddingVertical: 12 });
  expect(row().marginBottom).toBeUndefined();
  await laidOut(48);
  expect(row()).toMatchObject({ paddingVertical: 12, marginBottom: 4 });
  await root.unmount();
});

it("opens a pot's and the savings account's menu on a hold, and in TalkBack (AC-18)", async () => {
  const app = await mount(sections());
  const heading = `Épargne, ${first.spoken}`;
  for (const [label, menu] of [
    [pot.spoken, items({ kind: "pot", id: pot.id })],
    [heading, items({ kind: "account", id: bank })],
  ] as const) {
    ui.menu = null;
    await live(() => ui.buttons.get(label)?.onLongPress?.());
    expect(ui.haptic).toHaveBeenLastCalledWith("longPress");
    expect(ui.menu).toMatchObject({ open: true, groups: menu });
    await live(() => (ui.menu as Menu | null)?.onClose());
    ui.menu = null;
    expect(ui.buttons.get(label)?.accessibilityActions).toEqual([
      { name: "menu", label: "Plus d’actions" },
    ]);
    await live(() =>
      ui.buttons
        .get(label)
        ?.onAccessibilityAction?.({ nativeEvent: { actionName: "menu" } }),
    );
    expect(ui.menu).toMatchObject({ open: true, groups: menu });
  }
  // A hold never opens the page too.
  expect(ui.pot).not.toHaveBeenCalled();
  await app.unmount();
});

it("offers to keep a tried payment, only while it differs (AC-29)", async () => {
  const app = await mount(sections(car));
  const keep = () => [...ui.buttons.keys()].find((k) => k.startsWith("Garder"));
  expect(keep()).toBeUndefined();
  const tried = view.debts?.rows.find((r) => r.id === car)?.trials[0];
  await live(() => ui.choices?.onChange(String(tried?.extra)));
  expect(keep()).toBe("Garder 266 euros");
  await live(() => press("Garder 266 euros"));
  expect(ui.keep).toHaveBeenCalledWith(car, X.lines.pretAuto, 26600);
  await app.unmount();
});
