// Comptes' rows at large font sizes (10-accessibility § Text size and zoom:
// rows reflow, the amount drops under the label at 130 %+, nothing truncates
// an amount). The amount (or the row's trailing part) is the row's other item
// in a row that wraps. From 130 % (Plan's line rows' threshold) the name
// takes the whole line, so the amount always goes under it. Below, the name
// keeps a long word's width scaled by the font (88dp at 100 %): when both
// don't fit the amount goes under the name instead of squeezing the name to
// a few letters a line. The pending transfer row (owner round 2, item 9) has
// its own block: its amount trails the avatars, its buttons wrap at the end.
// A savings account's pots are rows nested under it (audit A1): indented to
// the account name's edge, one balance style, the tile's lines one step
// smaller, then _Non attribué_ (ink, no avatar).
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render, Text, type Tree } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  const chain = {
    duration: () => chain,
    withInitialValues: () => chain,
    springify: () => chain,
    damping: () => chain,
    stiffness: () => chain,
    mass: () => chain,
  };
  return {
    default: { View, Text },
    FadeIn: chain,
    ReduceMotion: { Never: "never" },
    withTiming: (n: number) => n,
    withDelay: (_: number, n: number) => n,
    LinearTransition: chain,
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("react-native-svg", () => {
  const Nothing = () => null;
  return {
    default: Nothing,
    Defs: Nothing,
    Line: Nothing,
    Pattern: Nothing,
    Rect: Nothing,
  };
});
vi.mock("./StarButton", () => ({
  StarButton: () => null,
  useStar: () => ({ on: false, label: "", toggle: () => {} }),
}));
vi.mock("../activity/DayHeader", () => ({ DayHeader: () => null }));
vi.mock("../activity/TransactionRow", () => ({ TransactionRow: () => null }));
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
/** Activity's swipe: its props, and its row drawn with `remove` = the action. */
const swipe = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
vi.mock("../activity/SwipeRow", () => ({
  SwipeAction: (props: {
    onAction: () => void;
    children: (remove: () => void) => ReactNode;
  }) => {
    swipe.props = props;
    return props.children(props.onAction);
  },
}));

const {
  AccountRowItem,
  LoanRowItem,
  NEST_INDENT,
  PendingRow,
  PotRowItem,
  SectionButton,
  SectionTitle,
  UnassignedRowItem,
  FactRow,
} = await import("./parts");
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
  label: "Non attribué",
  balance: "203,32 €",
  spoken: "Non attribué, 203 euros 32.",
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

const loan = {
  kind: "loan",
  id: "loan-1",
  accent: null,
  view: {
    name: "Prêt voiture",
    meta: "Depuis le compte courant",
    remainingLabel: "Reste à rembourser",
    remaining: "6 480,00 €",
    bar: null,
    count: null,
    spoken: "Prêt voiture.",
  },
} as unknown as Props<typeof LoanRowItem>["item"];

const instalment = {
  kind: "instalment",
  id: "inst-1",
  accent: null,
  view: {
    title: "Lave-linge en 4 fois",
    bar: null,
    paid: "Payé 150,00 €",
    toPay: "Reste 450,00 €",
    last: "Dernier paiement le 4 mars",
    spoken: "Lave-linge en 4 fois.",
  },
} as unknown as Props<typeof LoanRowItem>["item"];

const pending = {
  id: "pt-1",
  avatar: { kind: "account", icon: "account_balance" },
  target: { kind: "account", icon: "savings" },
  view: {
    title: "Virement à faire",
    heading: "Compte courant vers Livret A",
    why: "Reste de novembre, mis de côté à la clôture · depuis le 5 déc.",
    direction: "Du compte courant vers le Livret A",
    age: "Depuis le 5 déc.",
    amount: "50,00 €",
    spoken:
      "Virement à faire, 50 euros prévus, du compte courant vers Livret A, reste de novembre, mis de côté à la clôture, depuis le 5 décembre.",
    doneLabel: "C’est fait",
    ignoreLabel: "Ignorer",
  },
} as unknown as Props<typeof PendingRow>["item"];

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
    () => <PotRowItem item={pot} onPress={noop} onShowPending={noop} />,
    "Épargne générale",
    "1 240,00 €",
  ],
  [
    "non attribué row",
    () => <UnassignedRowItem row={unassigned} />,
    "Non attribué",
    "203,32 €",
  ],
  [
    "account row",
    () => <AccountRowItem item={account} onPress={noop} />,
    "Carte titres-restaurant",
    "84,20 €",
  ],
  [
    "loan row",
    () => <LoanRowItem item={loan} onPress={noop} />,
    "Prêt voiture",
    "6 480,00 €",
  ],
  [
    // The archived pot row's balance (ledger: its layout), as the others.
    "archived pot row",
    () => (
      <ArchivedPotRow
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
  [
    "instalment row",
    () => <LoanRowItem item={instalment} onPress={noop} />,
    "Payé 150,00 €",
    "Reste 450,00 €",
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
  "Comptes rows at font scale %s",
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
  "Comptes rows at font scale %s",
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
    const tree = render(
      <PotRowItem item={voyage} onPress={noop} onShowPending={noop} />,
    );
    const row = tree.nodes.find((n) => n.type === "Pressable");
    expect(row?.style.paddingStart).toBe(NEST_INDENT);
    const accountTree = render(
      <AccountRowItem item={account} onPress={noop} />,
    );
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
    const tree = render(
      <PotRowItem item={voyage} onPress={noop} onShowPending={noop} />,
    );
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

  it("is one focus stop saying its account, with _Voir le virement à faire_ as a custom action", () => {
    const onShowPending = vi.fn();
    const tree = render(
      <PotRowItem item={voyage} onPress={noop} onShowPending={onShowPending} />,
    );
    const row = tree.nodes.find((n) => n.type === "Pressable");
    if (!row) throw new Error("no row");
    expect(row.props.accessibilityLabel).toBe(
      "Poche Voyage, dans Livret A, 1800 euros.",
    );
    expect(row.props.accessibilityActions).toEqual([
      { name: "pending", label: "Voir le virement à faire" },
    ]);
    (row.props.onAccessibilityAction as (e: unknown) => void)({
      nativeEvent: { actionName: "pending" },
    });
    expect(onShowPending).toHaveBeenCalledOnce();
  });

  it("is a row, not a card: no pocket shape", () => {
    const tree = render(
      <PotRowItem item={voyage} onPress={noop} onShowPending={noop} />,
    );
    // The pocket card's shape is mocked as a bare View; the row has its
    // Pressable as the outermost node, with no View between it and the text.
    const row = tree.nodes.find((n) => n.type === "Pressable");
    expect(row?.parent).toBeNull();
    expect(row?.style.flexDirection).toBe("row");
  });

  it("_Non attribué_: ink, no avatar, at the pot names' edge, one focus stop", () => {
    const tree = render(<UnassignedRowItem row={unassigned} />);
    const label = style(tree, "Non attribué");
    expect(label.color).toBe(theme.pocket.ink);
    expect(style(tree, "203,32 €")).toMatchObject(
      amountTextStyle("body", "real"),
    );
    expect(style(tree, "203,32 €").color).toBe(theme.pocket.ink);
    const [outer] = tree.nodes;
    expect(outer?.props.accessible).toBe(true);
    expect(outer?.props.accessibilityLabel).toBe("Non attribué, 203 euros 32.");
    expect(outer?.style.paddingStart).toBe(NEST_INDENT + 40 + 16);
  });
});

// Audit item 14 (decided 15 December): pots holding more than the account
// close the list with a sentence, not a negative Non attribué.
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

describe("the pending transfer row (owner round 2, item 9)", () => {
  beforeEach(() => {
    device.fontScale = 1;
    swipe.props = {};
  });

  const row = (props: Partial<Props<typeof PendingRow>> = {}) =>
    render(
      <PendingRow
        item={pending}
        confirming={false}
        onDone={noop}
        onIgnore={noop}
        onOpen={noop}
        {...props}
      />,
    );

  it("reads top to bottom: the amount by the avatars, the direction, why and since when", () => {
    const tree = row();
    const texts = tree.nodes
      .filter((n) => n.type === "Text" && n.text)
      .map((n) => n.text);
    expect(texts).toEqual([
      "50,00 €",
      "Compte courant vers Livret A",
      "Reste de novembre, mis de côté à la clôture · depuis le 5 déc.",
      "Ignorer",
      "C’est fait",
    ]);
    // The amount trails the avatars in a row that wraps; never shrunk.
    const amount = tree.text("50,00 €");
    const head = tree.parentOf(amount);
    expect(head.style).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
    });
    expect(amount.style.marginStart).toBe("auto");
    expect(amount.style.flexShrink ?? 0).toBe(0);
  });

  it("keeps the confirmation inside the list while it fades, with no floating exit", () => {
    const card = row({ busy: true, confirming: true }).nodes.find(
      (n) =>
        n.props.importantForAccessibility === "no-hide-descendants" &&
        n.props.pointerEvents === "none",
    );
    expect(card).toBeDefined();
    expect(card?.props.exiting).toBeUndefined();
    expect(swipe.props.panel).toBeNull();
    expect(swipe.props.enabled).toBe(false);
  });

  it("the amount is amount.title, pencil until C’est fait", () => {
    const { pocket } = themeFor("light");
    expect(row().text("50,00 €").style.color).toBe(pocket.pencil);
    expect(row({ confirming: true }).text("50,00 €").style.color).toBe(
      pocket.ink,
    );
  });

  it("Ignorer is a muted text button, C’est fait a tonal one with check, at the end", () => {
    const tree = row();
    const ignore = tree.parentOf(tree.text("Ignorer"));
    const done = tree.parentOf(tree.text("C’est fait"));
    expect(ignore.props).toMatchObject({ variant: "text", tone: "muted" });
    expect(done.props).toMatchObject({ variant: "tonal", icon: "check" });
    expect(tree.commonParent(ignore, done).style).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-end",
    });
  });

  it("speaks the why; C’est fait and Ignorer are custom actions", () => {
    const onDone = vi.fn();
    const onIgnore = vi.fn();
    const tree = row({ onDone, onIgnore });
    const card = tree.nodes.find(
      (n) => n.props.accessibilityLabel === pending.view.spoken,
    );
    expect(card?.props.accessibilityActions).toEqual([
      { name: "done", label: "C’est fait" },
      { name: "ignore", label: "Ignorer" },
    ]);
    const act = card?.props.onAccessibilityAction as (e: unknown) => void;
    act({ nativeEvent: { actionName: "ignore" } });
    expect(onIgnore).toHaveBeenCalledTimes(1);
    act({ nativeEvent: { actionName: "done" } });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("swipes left to Ignorer on a neutral panel, offline too; no swipe while confirming", () => {
    row();
    expect(swipe.props.panel).toEqual({
      tone: "neutral",
      icon: "do_not_disturb_on",
      label: "Ignorer",
    });
    expect(swipe.props.enabled).toBe(true);
    row({ confirming: true });
    expect(swipe.props.enabled).toBe(false);
  });
});

describe("SectionTitle's count", () => {
  it("a plain number at the end, bodySmall onSurfaceVariant, spoken with the title", () => {
    const { colors } = themeFor("light");
    const title = "Virements à faire";
    const tree = render(<SectionTitle count={2}>{title}</SectionTitle>);
    const count = tree.text("2");
    expect(count.style.color).toBe(colors.onSurfaceVariant);
    const header = tree.parentOf(count);
    expect(header.props).toMatchObject({
      accessibilityRole: "header",
      accessibilityLabel: "Virements à faire, 2",
    });
    expect(header.style).toMatchObject({ flexDirection: "row" });
  });
});

// 03-typography § Money (audit X3): an amount set in a row's text widens its
// thousands separator on screen; the string keeps U+202F.
describe("the pending transfer row's thousands separator", () => {
  it("widens U+202F in the amount, the text unchanged", async () => {
    const { NNBSP, separatorSpacing } = await import("../pocket/separator");
    device.fontScale = 1;
    const big = {
      ...pending,
      view: { ...pending.view, amount: `1${NNBSP}250,00 €` },
    } as typeof pending;
    const tree = render(
      <PendingRow
        item={big}
        confirming={false}
        onDone={noop}
        onIgnore={noop}
        onOpen={noop}
      />,
    );
    const sep = tree.nodes.find((n) => n.type === "Text" && n.text === NNBSP);
    if (!sep) throw new Error("no widened separator");
    const amount = tree.parentOf(sep);
    expect(amount.text).toBe("1250,00 €");
    const style = amountTextStyle("title", "planned");
    expect(sep.style.letterSpacing).toBeCloseTo(
      separatorSpacing(
        Number(style.fontSize),
        Number(style.letterSpacing ?? 0),
      ),
    );
  });
});

// Audit S8 (decided 15 December): an account named after its type has no
// meta line once the shared meta leaves the type out.
describe("an account row without meta", () => {
  it("draws no empty meta line", () => {
    const bare = { ...account, view: { ...account.view, meta: "" } };
    const tree = render(<AccountRowItem item={bare} onPress={noop} />);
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

// TalkBack on the emulator (wave 7b fix round): Comptes read _Prêts_ before
// _Créer une poche_. Android orders a parent's children for accessibility
// by their place on screen, and the button's 48dp target, rounded to pixels,
// overlapped the next section's title by one pixel: overlapping, the one
// further left came first, the full-width title before the inset button.
// The button keeps a full-width box of its own, at the title's left edge, so
// the tie falls back to the top edge: the button first.
describe("a section's text button", () => {
  it("keeps a full-width wrapper Android doesn't flatten, so it reads before the next title", () => {
    const tree = render(
      <SectionButton label="Créer une poche" onPress={() => {}} />,
    );
    const [outer] = tree.nodes;
    expect(outer?.type).toBe("View");
    expect(outer?.props.collapsable).toBe(false);
    expect(outer?.style.alignSelf ?? "stretch").toBe("stretch");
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

// The lists' adds are quiet, as Plan's (audit X5).
describe("a list's add", () => {
  it("is a muted text button", () => {
    const tree = render(
      <SectionButton label="Ajouter un compte" onPress={() => {}} />,
    );
    const button = tree.nodes.find((n) => n.props.tone !== undefined);
    expect(button?.props.tone).toBe("muted");
  });
});

// The loan detail at 200 % (G-9): _Mensual/ité_ and _Restant/s_ broke in
// their fixed column. From 130 % the label sits over its value, as a
// transaction's detail rows.
describe("a fact row", () => {
  const row = (fontScale: number) => {
    device.fontScale = fontScale;
    const tree = render(
      <FactRow label="Mensualité" value="216 € le 10" tone="pencil" />,
    );
    const label = tree.text("Mensualité");
    return {
      label,
      row: tree.commonParent(label, tree.text("216 € le 10")),
    };
  };

  it("keeps the label's column beside the value at 100 %", () => {
    const at = row(1);
    expect(at.row.style.flexDirection).toBe("row");
    expect(at.label.style.width).toBe(112);
  });

  it("puts the label over the value, full width, from 130 %", () => {
    const at = row(1.3);
    expect(at.row.style.flexDirection).toBe("column");
    expect(at.label.style.width).toBeUndefined();
  });
});
