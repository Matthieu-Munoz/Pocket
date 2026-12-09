// Comptes' rows at large font sizes (10-accessibility § Text size and zoom:
// rows reflow, the amount drops under the label at 130 %+, nothing truncates
// an amount). The amount (or the row's trailing part) is the row's other item
// in a row that wraps. From 130 % (Plan's line rows' threshold) the name
// takes the whole line, so the amount always goes under it. Below, the name
// keeps a long word's width scaled by the font (88dp at 100 %): when both
// don't fit the amount goes under the name instead of squeezing the name to
// a few letters a line. A pending row's foot (its age and _C’est fait_) has
// no amount: it keeps the word's-width rule at every size.
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render, type Tree } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  const chain = { duration: () => chain, springify: () => chain };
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
    Button: ({ label, style }: { label: string; style?: unknown }) => (
      <Pressable style={style}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AccountRowItem, LoanRowItem, PendingRow, PotTile } = await import(
  "./parts"
);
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
  view: {
    title: "Virement à faire",
    direction: "Du compte courant vers le Livret A",
    age: "Depuis le 1er déc.",
    amount: "50,00 €",
    spoken: "Virement à faire, 50,00 €.",
    doneLabel: "C’est fait",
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
  [
    "pending row",
    () => (
      <PendingRow
        item={pending}
        confirming={false}
        onDone={noop}
        onOpen={noop}
      />
    ),
    "Virement à faire",
    "50,00 €",
  ],
  [
    "pending row's foot",
    () => (
      <PendingRow
        item={pending}
        confirming={false}
        onDone={noop}
        onOpen={noop}
      />
    ),
    "Depuis le 1er déc.",
    "C’est fait",
  ],
];

/** The rows whose name and amount stack from 130 % (all but the pending foot). */
const amountCases = cases.filter(([name]) => name !== "pending row's foot");
const footCase = cases.filter(([name]) => name === "pending row's foot");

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

    it.each(amountCases)(
      "%s: the amount stacks under the name",
      (_, element, name, amount) => {
        const parts = split(render(element()), name, amount);
        expectSplitRow(parts);
        // The name takes the whole line: the amount always wraps under it.
        expect(parts.name.style.minWidth).toBe("100%");
      },
    );

    it.each(footCase)(
      "%s: the age keeps a word's width, the button wraps under it when both don't fit",
      (_, element, name, amount) => {
        const parts = split(render(element()), name, amount);
        expectSplitRow(parts);
        expect(parts.name.style.minWidth).toBeCloseTo(88 * fontScale);
      },
    );
  },
);
