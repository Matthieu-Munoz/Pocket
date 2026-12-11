// Comptes before its first data (patterns § Empty, loading and error states):
// skeleton rows only while the first bootstrap is on its way; when it failed
// with nothing cached, the whole-screen error (`cloud_off`, the server's
// message, _Réessayer_ which refetches) instead of a skeleton forever. On
// the seed, a savings account's pots are nested under it with _Non
// attribué_, and there is no _Poches_ section (accounts.md, audit A1).

import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import type { LocalSnapshot } from "@/data/store";
import { bootstrapFixture } from "@/data/test-fixtures";
import { applyQueue, type LocalData } from "@/data/view";
import { render, type Tree } from "@/test/native-host";

const local = vi.hoisted(() => ({
  snapshot: { data: null, loading: true, error: null } as unknown,
  refresh: vi.fn(async () => {}),
}));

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
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("@/data/local", () => ({ useLocalData: () => local.snapshot }));
vi.mock("@/data/accounts", async () => {
  const { accountsFrom } = await import("@/data/accounts-data");
  return {
    useAccounts: () =>
      accountsFrom((local.snapshot as LocalSnapshot).data ?? null, true),
  };
});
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
vi.mock("./parts", async () => {
  const { Text } = await import("@/test/native-host");
  const Nothing = () => null;
  return {
    AccountRowItem: ({ item }: { item: { view: { name: string } } }) => (
      <Text>{`account:${item.view.name}`}</Text>
    ),
    LoanRowItem: Nothing,
    NEST_INDENT: 72,
    PendingRow: Nothing,
    PotRowItem: ({ item }: { item: { view: { name: string } } }) => (
      <Text>{`pot:${item.view.name}`}</Text>
    ),
    SectionButton: ({ label }: { label: string }) => (
      <Text>{`button:${label}`}</Text>
    ),
    SectionTitle: ({ children }: { children: string }) => (
      <Text>{`title:${children}`}</Text>
    ),
    UnassignedRowItem: ({ row }: { row: { balance: string } }) => (
      <Text>{`unassigned:${row.balance}`}</Text>
    ),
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

/** French typography's spaces as plain ones. */
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
const texts = (tree: Tree) =>
  tree.nodes.filter((n) => n.type === "Text").map((n) => plain(n.text));

function seed(change?: (b: ReturnType<typeof bootstrapFixture>) => void) {
  const b = bootstrapFixture();
  change?.(b);
  return applyQueue(b, emptyQueue()) as LocalData;
}

describe("Comptes on the seed (accounts.md § Android layout, audit A1)", () => {
  it("nests Livret A's pots under it, then _Non attribué_; no _Poches_ section", () => {
    const all = texts(show({ data: seed(), loading: false, error: null }));
    expect(all).not.toContain("title:Poches");
    const i = all.indexOf("account:Livret A");
    expect(all.slice(i, i + 6)).toEqual([
      "account:Livret A",
      "pot:Voyage",
      "pot:Épargne générale",
      "pot:Provision assurance auto",
      "unassigned:203,32 €",
      "account:Carte titres-restaurant",
    ]);
    // _Ajouter un compte_, then _Créer une poche_, under the list.
    const add = all.indexOf("button:Ajouter un compte");
    expect(add).toBeGreaterThan(all.indexOf("account:Espèces"));
    expect(all[add + 1]).toBe("button:Créer une poche");
  });

  it("no pots: _Pas encore de poche_ under the _Comptes_ list", () => {
    const all = texts(
      show({
        data: seed((b) => {
          b.pots = [];
        }),
        loading: false,
        error: null,
      }),
    );
    expect(all.some((t) => t.startsWith("pot:"))).toBe(false);
    const empty = all.indexOf("Pas encore de poche");
    expect(empty).toBeGreaterThan(all.indexOf("account:Espèces"));
    expect(empty).toBeLessThan(all.indexOf("title:Prêts"));
    expect(all).not.toContain("button:Créer une poche");
  });
});
