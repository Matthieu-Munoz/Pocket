// Comptes' rows at large font sizes (10-accessibility § Text size and zoom:
// rows reflow, the amount drops under the label at 130 %+, nothing truncates
// an amount). The amount (or the row's trailing part) is the row's other item
// in a row that wraps. From 130 % (Plan's line rows' threshold) the name
// takes the whole line, so the amount always goes under it. Below, the name
// keeps a long word's width scaled by the font (88dp at 100 %): when both
// don't fit the amount goes under the name instead of squeezing the name to
// a few letters a line. The pending transfer row (owner round 2, item 9) has
// its own block: its amount trails the avatars, its buttons wrap at the end.
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render, type Tree } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  const chain = {
    duration: () => chain,
    springify: () => chain,
    damping: () => chain,
    stiffness: () => chain,
    mass: () => chain,
  };
  return {
    default: { View },
    FadeOut: chain,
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

const { AccountRowItem, LoanRowItem, PendingRow, PotTile, SectionTitle } =
  await import("./parts");
const { themeFor } = await import("../theme-map");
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
    spoken: "Épargne générale, 1 240,00 €.",
  },
} as unknown as Props<typeof PotTile>["item"];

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
    "pot tile",
    () => <PotTile item={pot} onPress={noop} onShowPending={noop} />,
    "Épargne générale",
    "1 240,00 €",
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

  it("swipes left to Ignorer on a neutral panel; no swipe offline or while confirming", () => {
    row();
    expect(swipe.props.panel).toEqual({
      tone: "neutral",
      icon: "do_not_disturb_on",
      label: "Ignorer",
    });
    expect(swipe.props.enabled).toBe(true);
    row({ online: false });
    expect(swipe.props.enabled).toBe(false);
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
