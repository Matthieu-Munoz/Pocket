// The pot detail as accounts.md § Pot detail draws it (visual hierarchy
// audit, A2): under the balance, the target (pencil), the bar, the
// projection; the pot's _virement à faire_ shown once, as its row, with no
// _dont 180 € à reprendre_ line repeating it (the bar's dashed part already
// shows what is owed back); then _Payer avec cette poche_, _Alimentée par_.

import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, ids } from "@/data/test-fixtures";
import { applyQueue, type LocalData } from "@/data/view";
import { render } from "@/test/native-host";

const local = vi.hoisted(() => ({ data: null as unknown }));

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
vi.mock("@/data/local", () => ({
  useLocalData: () => ({ data: local.data, loading: false, error: null }),
}));
vi.mock("@/data/accounts", async () => {
  const { accountsFrom } = await import("@/data/accounts-data");
  return {
    useAccounts: () => accountsFrom(local.data as LocalData, true),
  };
});
vi.mock("@/data/api", () => ({ api: {} }));
vi.mock("@/data/sync", () => ({ refresh: async () => {} }));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../ahead/open-month", () => ({ openProjection: () => {} }));
vi.mock("../plan/OverflowMenu", () => ({
  BAR_MENU_ANCHOR: {},
  OverflowMenu: () => null,
}));
vi.mock("../plan/useOnline", () => ({
  useOnline: () => true,
  writeErrorMessage: () => "",
}));
vi.mock("../pocket/EmptyState", () => ({ EmptyState: () => null }));
vi.mock("../pocket/MoneyText", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    MoneyText: ({ cents }: { cents: number }) => (
      <Text>{`money:${cents}`}</Text>
    ),
    widenSeparators: (text: string) => text,
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: ({ label }: { label: string }) => (
      <Pressable>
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
vi.mock("./AccountSheets", () => ({
  CorrectSheet: () => null,
  PendingSheet: () => null,
}));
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
vi.mock("./usePendingDone", () => ({
  usePendingDone: () => ({ confirming: new Set(), done: () => {} }),
}));
vi.mock("./usePendingIgnore", () => ({
  usePendingIgnore: () => ({
    online: true,
    ignore: () => {},
    generation: () => 0,
  }),
}));

const { PotDetailScreen } = await import("./AccountDetails");

/** French typography's spaces as plain ones. */
const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("Voyage's detail on the seed (accounts.md § Pot detail, A2)", () => {
  local.data = applyQueue(bootstrapFixture(), emptyQueue());
  const texts = render(<PotDetailScreen id={ids.pots.voyage} />)
    .nodes.filter((n) => n.type === "Text")
    .map((n) => plain(n.text));

  it("reads as drawn: balance, target, bar, projection, then the transfer, then Payer avec cette poche", () => {
    const order = [
      "money:180000",
      "sur 3 000 € (objectif juin)",
      "bar",
      "200 € par mois, à ce rythme 2 820 € en juin",
      "pending:Poche Voyage vers Compte courant",
      "Payer avec cette poche",
      "title:Alimentée par",
    ].map((t) => texts.indexOf(t));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("shows the 180 € owed back once, as the transfer's row", () => {
    expect(texts.filter((t) => t.startsWith("pending:"))).toHaveLength(1);
    expect(texts.some((t) => t.includes("à reprendre"))).toBe(false);
  });
});
