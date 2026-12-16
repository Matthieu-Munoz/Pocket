// The account detail's over-balance row (accounts.md, audit item 14; ledger
// MP-P4): the sentence drawn with €, read in words, as the Comptes list and
// setup's step 3 read it, from `ACCOUNTS_COPY` (no local alias).

import { ACCOUNTS_COPY, type Cents } from "@pocket/shared";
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
    widenSeparators: (text: string) => text,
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

vi.mock("./detail-model", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./detail-model")>();
  return {
    ...actual,
    // The account's pots 20 € over its balance.
    accountDetail: (...args: Parameters<typeof actual.accountDetail>) => {
      const detail = actual.accountDetail(...args);
      if (!detail?.inAccount) return detail;
      return {
        ...detail,
        inAccount: { ...detail.inAccount, unassigned: -2000 as Cents },
      };
    },
  };
});

const { AccountDetailScreen } = await import("./AccountDetails");

describe("an account whose pots exceed its balance (MP-P4)", () => {
  local.data = applyQueue(bootstrapFixture(), emptyQueue());
  const tree = render(<AccountDetailScreen id={ids.accounts.livretA} />);
  const sentence = tree.text(ACCOUNTS_COPY.potsOver(2000 as Cents));
  const row = tree.parentOf(tree.parentOf(tree.parentOf(sentence)));

  it("shows the sentence and reads it in words, from ACCOUNTS_COPY", () => {
    expect(row.props.accessible).toBe(true);
    expect(row.props.accessibilityLabel).toBe(
      ACCOUNTS_COPY.potsOverSpoken(2000 as Cents),
    );
  });
});

describe("an account's actions (audit A5)", () => {
  it("one tonal button, _Corriger le solde_; _Virement_ is text", () => {
    const tree = render(<AccountDetailScreen id={ids.accounts.livretA} />);
    const variant = (label: string) =>
      tree.parentOf(tree.text(label)).props.variant;
    expect(variant("Corriger le solde")).toBe("tonal");
    expect(variant("Virement")).toBe("text");
  });
});
