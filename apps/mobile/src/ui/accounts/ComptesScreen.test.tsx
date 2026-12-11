// Comptes before its first data (patterns § Empty, loading and error states):
// skeleton rows only while the first bootstrap is on its way; when it failed
// with nothing cached, the whole-screen error (`cloud_off`, the server's
// message, _Réessayer_ which refetches) instead of a skeleton forever.

import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalSnapshot } from "@/data/store";
import { render } from "@/test/native-host";

const local = vi.hoisted(() => ({
  snapshot: { data: null, loading: true, error: null } as unknown,
  refresh: vi.fn(async () => {}),
}));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("@/data/local", () => ({ useLocalData: () => local.snapshot }));
vi.mock("@/data/accounts", () => ({ useAccounts: () => null }));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("@/data/sync", () => ({ refresh: local.refresh }));
vi.mock("../bars/Headers", () => ({ TitleHeader: () => null }));
vi.mock("../plan/OverflowMenu", () => ({
  BAR_MENU_ANCHOR: {},
  OverflowMenu: () => null,
}));
vi.mock("../session-store", () => ({ useSessionStore: () => [0, () => {}] }));
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../system/Screen", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Screen: ({ children }: { children: ReactNode }) => <View>{children}</View>,
    ScreenScrollView: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => (
      <Pressable onPress={onPress}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../pocket/EmptyState", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    EmptyState: (p: { icon: string; title: string; action: ReactNode }) => (
      <View testID={`empty-${p.icon}`}>
        <Text>{p.title}</Text>
        {p.action}
      </View>
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./AccountSheets", () => ({ PendingSheet: () => null }));
vi.mock("./parts", () => {
  const Nothing = () => null;
  return {
    AccountRowItem: Nothing,
    LoanRowItem: Nothing,
    PendingRow: Nothing,
    PotTile: Nothing,
    SectionButton: Nothing,
    SectionTitle: Nothing,
  };
});
vi.mock("./routes", () => {
  const go = () => {};
  return {
    showPendingRequest: {},
    openAccount: go,
    openArchived: go,
    openLineEditor: go,
    openLoan: go,
    openNewAccount: go,
    openNewPot: go,
    openPot: go,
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

const { ComptesScreen } = await import("./ComptesScreen");

function show(snapshot: LocalSnapshot) {
  local.snapshot = snapshot;
  return render(<ComptesScreen />);
}

const skeleton = (tree: ReturnType<typeof render>) =>
  tree.nodes.some((n) => n.props.accessibilityLabel === "Chargement…");

describe("Comptes before its first data", () => {
  beforeEach(() => local.refresh.mockClear());

  it("shows skeleton rows while the first bootstrap is on its way", () => {
    const tree = show({ data: null, loading: true, error: null });
    expect(skeleton(tree)).toBe(true);
    expect(tree.nodes.some((n) => n.props.testID === "empty-cloud_off")).toBe(
      false,
    );
  });

  it("shows the server's message and Réessayer when it failed, nothing cached", () => {
    const tree = show({
      data: null,
      loading: false,
      error: {
        code: "network",
        message: "Le serveur ne répond pas. Réessaie dans un moment.",
      } as LocalSnapshot["error"],
    });
    expect(skeleton(tree)).toBe(false);
    expect(tree.nodes.some((n) => n.props.testID === "empty-cloud_off")).toBe(
      true,
    );
    tree.text("Le serveur ne répond pas. Réessaie dans un moment.");
    const retry = tree.parentOf(tree.text("Réessayer"));
    (retry.props.onPress as () => void)();
    expect(local.refresh).toHaveBeenCalledOnce();
  });
});
