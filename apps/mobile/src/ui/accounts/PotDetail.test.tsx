// The pot detail as accounts.md § Pot detail draws it (visual hierarchy
// audit, A2 and A5; wave 7g): under the balance, _dont 180 € à reprendre_
// and the target (pencil), the bar, the projection; its transfer's card
// stays in Comptes' list, where it is settled; then one tonal button,
// _Payer avec cette poche_, the rest text buttons; then _Alimentée par_.

import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, ids } from "@/data/test-fixtures";
import { applyQueue, type LocalData } from "@/data/view";
import { render } from "@/test/native-host";

const local = vi.hoisted(() => ({ data: null as unknown }));
const widened = vi.hoisted(() => new Set<string>());

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-gesture-handler", async () => {
  const { View } = await import("@/test/native-host");
  return { GestureHandlerRootView: View };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("expo-router", () => ({
  router: { back: () => {}, canGoBack: () => true, replace: () => {} },
}));
vi.mock("./StarButton", () => ({
  StarButton: () => null,
  useStar: () => ({ on: false, label: "", toggle: () => {} }),
}));
vi.mock("../plan/pocket-store", async () => {
  const { accountsFrom } = await import("@/data/accounts-data");
  return {
    localApi: {},
    usePocketData: () => ({ data: local.data, loading: false, failed: false }),
    usePocketAccounts: () => accountsFrom(local.data as LocalData, true),
  };
});
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../ahead/open-month", () => ({ openProjection: () => {} }));
vi.mock("../plan/OverflowMenu", () => ({
  BAR_MENU_ANCHOR: {},
  OverflowMenu: () => null,
}));
vi.mock("../plan/useOnline", () => ({
  writeErrorMessage: () => "",
}));
vi.mock("../pocket/EmptyState", () => ({ EmptyState: () => null }));
vi.mock("../pocket/MoneyText", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    MoneyText: ({ cents }: { cents: number }) => (
      <Text>{`money:${cents}`}</Text>
    ),
    widenSeparators: (text: string) => {
      widened.add(text);
      return text;
    },
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: ({ label, variant }: { label: string; variant: string }) => (
      <Pressable variant={variant}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../system/Screen", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Screen: ({ children }: { children?: ReactNode }) => <View>{children}</View>,
    ScreenScrollView: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: () => {} }),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./AccountSheets", () => ({ CorrectSheet: () => null }));
vi.mock("./ArchivedPots", () => ({ ArchivedPotRow: () => null }));
vi.mock("./parts", async () => {
  const { Text } = await import("@/test/native-host");
  const Nothing = () => null;
  return {
    AccountRowItem: Nothing,
    FactRow: Nothing,
    HistoryList: Nothing,
    PendingRow: ({ item }: { item: { view: { heading: string } } }) => (
      <Text>{`pending:${item.view.heading}`}</Text>
    ),
    PotAvatar: Nothing,
    PotBar: () => <Text>bar</Text>,
    SectionTitle: ({ children }: { children: string }) => (
      <Text>{`title:${children}`}</Text>
    ),
  };
});
vi.mock("./routes", () => {
  const go = () => {};
  return {
    openEditAccount: go,
    openEditPot: go,
    openLineEditor: go,
    openPayWithPot: go,
    openPot: go,
    openTransaction: go,
    openTransferFrom: go,
  };
});

const { PotDetailScreen } = await import("./AccountDetails");

/** French typography's spaces as plain ones. */
const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("Voyage's detail on the seed (accounts.md § Pot detail, A2)", () => {
  local.data = applyQueue(bootstrapFixture(), emptyQueue());
  const tree = render(<PotDetailScreen id={ids.pots.voyage} />);
  const texts = tree.nodes
    .filter((n) => n.type === "Text")
    .map((n) => plain(n.text));

  it("reads as drawn: balance, what it owes, target, bar, projection, then Payer avec cette poche", () => {
    const order = [
      "money:180000",
      "dont 180 € à reprendre",
      "sur 3 000 € (objectif juin)",
      "bar",
      "200 € par mois, à ce rythme 2 820 € en juin",
      "Payer avec cette poche",
      "Virement",
      "title:Alimentée par",
    ].map((t) => texts.indexOf(t));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("says the 180 € owed back once; the transfer's card stays in the list", () => {
    expect(texts.some((t) => t.startsWith("pending:"))).toBe(false);
    expect(texts.filter((t) => t.includes("à reprendre"))).toHaveLength(1);
  });

  it("has one tonal button, the rest text buttons (A5)", () => {
    const buttons = tree.nodes.filter((n) => n.props.variant !== undefined);
    expect(buttons.map((n) => n.props.variant).sort()).toEqual([
      "text",
      "text",
      "text",
      "tonal",
    ]);
    expect(
      tree.parentOf(tree.text("Payer avec cette poche")).props.variant,
    ).toBe("tonal");
  });

  it("shows the thousands separator in every amount written in a text (R3)", () => {
    const written = tree.nodes
      .filter((n) => n.type === "Text" && n.text.includes("€"))
      .map((n) => n.text);
    expect(written.length).toBeGreaterThan(0);
    expect(written.filter((t) => !widened.has(t))).toEqual([]);
  });
});
