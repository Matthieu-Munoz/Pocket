// Home's pages (home.md § Account pages): which one a scroll rests on, the
// one that is read, and the dots' single stop.
import type { HomeAccount, Id, IsoDate } from "@pocket/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";

const spring = vi.hoisted(() => vi.fn((value: number) => value));
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    useSharedValue: (value: number) => ({ value }),
    useAnimatedStyle: () => ({}),
    withSpring: spring,
  };
});
const scroll = vi.hoisted(() => ({
  end: (_event: unknown) => {},
  layout: (_event: unknown) => {},
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    ScrollView: ({
      children,
      onMomentumScrollEnd,
      onLayout,
    }: {
      children: ReactNode;
      onMomentumScrollEnd: typeof scroll.end;
      onLayout?: typeof scroll.layout;
    }) => {
      scroll.end = onMomentumScrollEnd;
      if (onLayout) scroll.layout = onLayout;
      return children;
    },
  })),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/Pressable", async () => {
  const { Pressable } = await import("@/test/native-host");
  return {
    Pressable,
    ScrollPress: ({ children }: { children: ReactNode }) => children,
  };
});
vi.mock("../system/RingPressable", async () => {
  const { Pressable } = await import("@/test/native-host");
  return { RingPressable: Pressable };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AccountSection, HomePages, pageAt } = await import("./HomePages");

describe("pageAt", () => {
  it("is the nearest page, inside the list", () => {
    expect(pageAt(0, 360, 3)).toBe(0);
    expect(pageAt(361.4, 360, 3)).toBe(1);
    expect(pageAt(719, 360, 3)).toBe(2);
    expect(pageAt(2000, 360, 3)).toBe(2);
    expect(pageAt(-20, 360, 3)).toBe(0);
    expect(pageAt(100, 0, 3)).toBe(0);
  });
});

describe("HomePages", () => {
  it("opens on the first page, the only one shown", () => {
    const shown: Record<string, boolean> = {};
    const page = (name: string) => ({
      key: name,
      name,
      content: (on: boolean) => {
        shown[name] = on;
        return null;
      },
    });
    render(<HomePages pages={[page("Compte courant"), page("Récap")]} />);
    expect(shown).toEqual({ "Compte courant": true, Récap: false });
  });
});

it("a single account has no paging controls", () => {
  const tree = render(
    <HomePages pages={[{ key: "a", name: "Compte", content: () => null }]} />,
  );
  expect(
    tree.nodes.some((n) => n.props.accessibilityRole === "adjustable"),
  ).toBe(false);
});

it("uses the scroller width and keeps the selected account across reordering", async () => {
  let selected = "";
  const draw = (...ids: string[]) => (
    <HomePages
      pages={ids.map((key) => ({
        key,
        name: key,
        content: (shown: boolean) => {
          if (shown) selected = key;
          return null;
        },
      }))}
    />
  );
  const root = await mount(draw("a", "b", "c"));
  try {
    await live(() =>
      scroll.layout({ nativeEvent: { layout: { width: 240 } } }),
    );
    await live(() =>
      scroll.end({ nativeEvent: { contentOffset: { x: 480 } } }),
    );
    expect(selected).toBe("c");
    expect(spring).toHaveBeenCalledWith(
      16,
      expect.objectContaining({ mass: 1 }),
    );
    expect(spring).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ mass: 1 }),
    );
    await root.rerender(draw("a", "c", "b"));
    expect(selected).toBe("c");
    await root.rerender(draw("a", "b"));
    expect(selected).toBe("a");
  } finally {
    await root.unmount();
  }
});

it("keeps the recap and pager on one wrapping row, with the account opening its own amounts", () => {
  const account: HomeAccount = {
    id: "a" as Id,
    name: "Courant",
    kind: "current",
    until: "2027-01-04" as IsoDate,
    figures: {
      balance: 22000,
      remaining: 1000,
      committedToCome: 5000,
      incomeToCome: 0,
      transfersIn: 0,
      transfersOut: 0,
      items: [],
      transfers: [],
      left: 16000,
    },
  };
  let target = "";
  const tree = render(
    <AccountSection
      pages={{
        pages: [
          account,
          {
            ...account,
            id: "b" as Id,
            name: "Épargne",
            kind: "savings",
            figures: { ...account.figures, left: -100 },
          },
        ],
        recap: [account],
      }}
      onAccount={(id) => {
        target = id;
      }}
      onAll={() => {
        target = "all";
      }}
    />,
  );
  const card = tree.parentOf(tree.text("Courant"));
  (card.props.onPress as () => void)();
  expect(target).toBe("a");
  expect(tree.nodes.map((n) => n.text)).toEqual(
    expect.arrayContaining([
      "Solde",
      "220,00 €",
      "Solde prévu au 4 janvier",
      "Solde négatif prévu",
      "160,00 €",
    ]),
  );
  const amounts = tree.nodes.find((n) =>
    String(n.props.accessibilityLabel).startsWith("Courant, solde"),
  );
  if (!amounts) throw Error("missing balance detail");
  (amounts.props.onPress as () => void)();
  expect(target).toBe("a");
  expect(tree.parentOf(amounts).props.importantForAccessibility).toBe("auto");
  const savings = tree.nodes.find((n) =>
    String(n.props.accessibilityLabel).startsWith("Épargne, solde"),
  );
  if (!savings) throw Error("missing inactive page");
  expect(tree.parentOf(savings).props.importantForAccessibility).toBe(
    "no-hide-descendants",
  );
  const all = tree.text("Comptes");
  expect(tree.parentOf(all).props.accessibilityLabel).toBe(
    "Comptes de l’accueil",
  );
  (tree.parentOf(all).props.onPress as () => void)();
  expect(target).toBe("all");
  const pager = tree.nodes.find(
    (n) => n.props.accessibilityRole === "adjustable",
  );
  if (!pager) throw Error("missing account pager");
  expect(tree.commonParent(card, all)).toBe(tree.commonParent(pager, all));
  expect(tree.commonParent(pager, all).style).toMatchObject({
    flexDirection: "row",
    flexWrap: "wrap",
  });
});
