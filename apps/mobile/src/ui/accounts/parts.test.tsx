// Setup and archive rows reflow at large font sizes. From 130 % the amount
// drops under the label. Below, the name keeps a word's width.
// A savings account's pots are rows nested under it (audit A1): indented to
// the account name's edge, one balance style, the tile's lines one step
// smaller, then _Sans poche_ (ink, no avatar).
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render, Text, type Tree } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: { View, Text },
    ReduceMotion: { Never: "never" },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("react-native-svg", () => {
  const Nothing = () => null;
  return {
    default: Nothing,
    Rect: Nothing,
  };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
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
    Button: ({
      label,
      style,
      ...props
    }: {
      label: string;
      style?: unknown;
    }) => (
      <Pressable style={style} {...props}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
const { AccountRowItem, NEST_INDENT, PotRowItem, UnassignedRowItem } =
  await import("./parts");
const { ArchivedPotRow } = await import("./ArchivedPots");
const { formatMoney } = await import("@pocket/shared");
const { themeFor } = await import("../theme-map");
const { amountTextStyle, textStyle } = await import("../fonts");
type Props<T extends (p: never) => unknown> = Parameters<T>[0];

const pot = {
  id: "pot-1",
  avatar: { kind: "pot", icon: "savings", color: null },
  view: {
    name: "Épargne générale",
    account: "Livret A",
    balance: "1 240,00 €",
    bar: null,
    target: null,
    projection: null,
    pending: null,
    pendingAction: null,
    spoken: "Poche Épargne générale, 1 240,00 €.",
  },
  spoken: "Poche Épargne générale, dans Livret A, 1 240,00 €.",
} as unknown as Props<typeof PotRowItem>["item"];

const voyage = {
  id: "pot-2",
  avatar: { kind: "pot", icon: "flight", color: null },
  view: {
    name: "Voyage",
    account: "Livret A",
    balance: "1 800,00 €",
    bar: { fill: 162000, owed: 18000, track: 300000 },
    target: "1 800,00 € sur 3 000 € (objectif juin)",
    projection: {
      text: "200 € par mois, à ce rythme 2 820 € en juin",
      tone: "pencil",
    },
    pending: "180 € à reprendre",
    pendingAction: "Voir le virement à faire",
    spoken: "Poche Voyage, 1800 euros.",
  },
  spoken: "Poche Voyage, dans Livret A, 1800 euros.",
} as unknown as Props<typeof PotRowItem>["item"];

const unassigned = {
  label: "Sans poche",
  balance: "203,32 €",
  spoken: "Sans poche, 203 euros 32.",
};

const account = {
  icon: "restaurant",
  view: {
    name: "Carte titres-restaurant",
    meta: "Titres-restaurant",
    balance: "84,20 €",
    spoken: "Carte titres-restaurant, 84,20 €.",
  },
} as Props<typeof AccountRowItem>["item"];

const noop = () => {};

/** The row holding `name` and `amount`, and each one's item in it. */
function split(tree: Tree, name: string, amount: string) {
  const a = tree.text(name);
  const b = tree.text(amount);
  const row = tree.commonParent(a, b);
  return { row, name: tree.itemIn(row, a), amount: tree.itemIn(row, b) };
}

const cases: [string, () => ReactNode, string, string][] = [
  [
    "nested pot row",
    () => <PotRowItem item={pot} onPress={noop} />,
    "Épargne générale",
    "1 240,00 €",
  ],
  [
    "Sans poche row",
    () => <UnassignedRowItem row={unassigned} />,
    "Sans poche",
    "203,32 €",
  ],
  [
    "account row",
    () => <AccountRowItem item={account} />,
    "Carte titres-restaurant",
    "84,20 €",
  ],
  [
    // The archived pot row's balance (ledger: its layout), as the others.
    "archived pot row",
    () => (
      <ArchivedPotRow
        onPress={() => {}}
        pot={
          {
            id: "pot-9",
            name: "Vacances",
            balance: 8420,
          } as unknown as Props<typeof ArchivedPotRow>["pot"]
        }
        look={{ kind: "pot", icon: "savings", color: null }}
        action={null}
      />
    ),
    "Vacances",
    formatMoney(8420, { centsMode: "always" }),
  ],
];

function expectSplitRow(parts: ReturnType<typeof split>) {
  expect(parts.row.style).toMatchObject({
    flexDirection: "row",
    flexWrap: "wrap",
  });
  expect(parts.name.style).toMatchObject({
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    maxWidth: "100%",
  });
  // The amount is the row's other item, never shrunk (money is whole).
  expect(parts.amount).not.toBe(parts.name);
  expect(parts.amount.style.flexShrink ?? 0).toBe(0);
  expect(parts.amount.style.flex).toBeUndefined();
}

describe.each([1, Math.fround(1.15)])(
  "Setup and archive rows at font scale %s",
  (fontScale) => {
    beforeEach(() => {
      device.fontScale = fontScale;
    });

    it.each(cases)(
      "%s: the name keeps a word's width, the amount wraps under it when both don't fit",
      (_, element, name, amount) => {
        const parts = split(render(element()), name, amount);
        expectSplitRow(parts);
        expect(parts.name.style.minWidth).toBeCloseTo(88 * fontScale);
      },
    );
  },
);

describe.each([Math.fround(1.3), 2])(
  "Setup and archive rows at font scale %s",
  (fontScale) => {
    beforeEach(() => {
      device.fontScale = fontScale;
    });

    it.each(cases)(
      "%s: the amount stacks under the name",
      (_, element, name, amount) => {
        const parts = split(render(element()), name, amount);
        expectSplitRow(parts);
        // The name takes the whole line: the amount always wraps under it.
        expect(parts.name.style.minWidth).toBe("100%");
      },
    );
  },
);

describe("pots nested under their account (accounts.md § Android layout, A1)", () => {
  beforeEach(() => {
    device.fontScale = 1;
  });
  const theme = themeFor("light");
  const style = (tree: Tree, text: string) => tree.text(text).style;

  // Audit question 12 (decided 15 December): the account outweighs its
  // pots, amount.title over their amount.body, as the web draws it.
  it("the nested row starts at the account name's edge, its balance amount.body ink, one step under the account's amount.title", () => {
    expect(NEST_INDENT).toBe(16 + 40 + 16);
    const tree = render(<PotRowItem item={voyage} onPress={noop} />);
    const row = tree.nodes.find((n) => n.type === "Pressable");
    expect(row?.style.paddingStart).toBe(NEST_INDENT);
    const accountTree = render(<AccountRowItem item={account} />);
    const balance = style(tree, "1 800,00 €");
    expect(balance).toMatchObject(amountTextStyle("body", "real"));
    const accountBalance = style(accountTree, "84,20 €");
    expect(accountBalance).toMatchObject(amountTextStyle("title", "real"));
    expect(accountBalance.color).toBe(theme.pocket.ink);
    expect(Number(balance.fontSize)).toBeLessThan(
      Number(accountBalance.fontSize),
    );
    expect(balance.color).toBe(theme.pocket.ink);
    expect(style(tree, "Voyage")).toMatchObject(textStyle("bodyLarge"));
  });

  it("keeps the tile's target, projection (pencil) and à reprendre lines, in bodySmall", () => {
    const tree = render(<PotRowItem item={voyage} onPress={noop} />);
    const small = textStyle("bodySmall");
    const target = style(tree, "1 800,00 € sur 3 000 € (objectif juin)");
    expect(target).toMatchObject(small);
    const projection = style(
      tree,
      "200 € par mois, à ce rythme 2 820 € en juin",
    );
    expect(projection).toMatchObject(small);
    expect(projection.color).toBe(theme.pocket.pencil);
    const pending = style(tree, "180 € à reprendre");
    expect(pending).toMatchObject(small);
    expect(pending.color).toBe(theme.pocket.pencil);
  });

  it("offers a single edit target that names the account even with a pending transfer", () => {
    const edit = vi.fn();
    const tree = render(
      <PotRowItem item={voyage} onPress={edit} hint="Modifier la poche" />,
    );
    const controls = tree.nodes.filter((n) => n.type === "Pressable");
    expect(controls).toHaveLength(1);
    const [row] = controls;
    if (!row) throw new Error("no row");
    expect(row.props.accessibilityLabel).toBe(
      "Poche Voyage, dans Livret A, 1800 euros.",
    );
    expect(row.props.accessibilityHint).toBe("Modifier la poche");
    expect(row.props.accessibilityActions).toBeUndefined();
    expect(row.props.onFocus).toBeTypeOf("function");
    (row.props.onPress as () => void)();
    expect(edit).toHaveBeenCalledOnce();
  });

  it("is a row, not a card: no pocket shape", () => {
    const tree = render(<PotRowItem item={voyage} onPress={noop} />);
    // The pocket card's shape is mocked as a bare View; the row has its
    // Pressable as the outermost node, with no View between it and the text.
    const row = tree.nodes.find((n) => n.type === "Pressable");
    expect(row?.parent).toBeNull();
    expect(row?.style.flexDirection).toBe("row");
  });

  it("_Sans poche_: ink, no avatar, at the pot names' edge, one focus stop", () => {
    const tree = render(<UnassignedRowItem row={unassigned} />);
    const label = style(tree, "Sans poche");
    expect(label.color).toBe(theme.pocket.ink);
    expect(style(tree, "203,32 €")).toMatchObject(
      amountTextStyle("body", "real"),
    );
    expect(style(tree, "203,32 €").color).toBe(theme.pocket.ink);
    const [outer] = tree.nodes;
    expect(outer?.props.accessible).toBe(true);
    expect(outer?.props.accessibilityLabel).toBe("Sans poche, 203 euros 32.");
    expect(outer?.style.paddingStart).toBe(NEST_INDENT + 40 + 16);
  });
});

// Audit item 14 (decided 15 December): pots holding more than the account
// close the list with a sentence, not a negative Sans poche.
describe("pots over their account's balance", () => {
  it("the last row is the sentence: bodyMedium ink, nothing on the amount column, one stop", () => {
    const sentence = "Les poches dépassent le solde de 20 €.";
    const tree = render(
      <UnassignedRowItem
        row={{ label: sentence, balance: null, spoken: sentence }}
      />,
    );
    const text = tree.text(sentence);
    expect(text.style).toMatchObject(textStyle("bodyMedium"));
    expect(text.style.color).toBe(themeFor("light").pocket.ink);
    expect(tree.nodes.filter((n) => n.type === "Text")).toHaveLength(1);
    const [outer] = tree.nodes;
    expect(outer?.props.accessibilityLabel).toBe(sentence);
  });

  it("is a polite live region only when `live` (setup step 3, MP-P4)", () => {
    const sentence = "Les poches dépassent le solde de 20 €.";
    const row = { label: sentence, balance: null, spoken: sentence };
    const [quiet] = render(<UnassignedRowItem row={row} />).nodes;
    expect(quiet?.props.accessibilityLiveRegion).toBe("none");
    const [live] = render(<UnassignedRowItem row={row} live />).nodes;
    expect(live?.props.accessibilityLiveRegion).toBe("polite");
  });
});

// Audit S8 (decided 15 December): an account named after its type has no
// meta line once the shared meta leaves the type out.
describe("an account row without meta", () => {
  it("draws no empty meta line", () => {
    const bare = { ...account, view: { ...account.view, meta: "" } };
    const tree = render(<AccountRowItem item={bare} />);
    expect(tree.nodes.filter((n) => n.type === "Text")).toHaveLength(2);
  });
});

// Setup step 3 (setup.md § Step 3): each savings account is the header its
// pots sit under.
describe("an account row as a header", () => {
  it("is a header when asked, one focus stop with its spoken label", () => {
    const tree = render(<AccountRowItem item={account} header />);
    const stop = tree.nodes.find(
      (n) => n.props.accessibilityLabel === account.view.spoken,
    );
    expect(stop?.props.accessibilityRole).toBe("header");
    expect(
      render(<AccountRowItem item={account} />).nodes.some(
        (n) => n.props.accessibilityRole === "header",
      ),
    ).toBe(false);
  });
});

// Nothing after an amount (audit X2): _Désarchiver_ goes under the row's
// text, the balance stays at the row's end; and it is a stop of its own, not
// inside the row's.
describe("an archived row's _Désarchiver_", () => {
  it.each([
    [
      "an account",
      () => <AccountRowItem item={account} action={<Text>Désarchiver</Text>} />,
    ],
    [
      "a pot",
      () => (
        <ArchivedPotRow
          onPress={() => {}}
          pot={{ name: "Voyage", balance: 0, available: 0 } as never}
          look={{ kind: "pot", icon: "savings", color: null } as never}
          action={<Text>Désarchiver</Text>}
        />
      ),
    ],
  ])("%s: under the row, outside its stop", (_name, element) => {
    device.fontScale = 1;
    const tree = render(element());
    const action = tree.text("Désarchiver");
    const stop = tree.nodes.find((n) => n.props.accessible === true);
    if (!stop) throw new Error("no stop");
    const shared = tree.commonParent(action, stop);
    expect(shared.style.flexDirection ?? "column").toBe("column");
    expect(action.id).toBeGreaterThan(stop.id);
    expect(shared.id).toBeLessThan(stop.id);
  });
});
