// Comptes before its data (patterns § Empty, loading and error states):
// skeleton rows only while the local store opens; when it couldn't open, the
// whole-screen error (_Impossible de charger cette partie._, _Réessayer_
// which opens it again) instead of a skeleton forever. On
// the seed, a savings account's pots are nested under it with _Non
// attribué_, and there is no _Poches_ section (accounts.md, audit A1).

import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture } from "@/data/test-fixtures";
import { applyQueue, type LocalData } from "@/data/view";
import { render, type Tree } from "@/test/native-host";

type Snapshot = { data: LocalData | null; loading: boolean; failed: boolean };

const local = vi.hoisted(() => ({
  snapshot: { data: null, loading: true, failed: false } as Snapshot,
  retryOpen: vi.fn(),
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
vi.mock("./StarButton", () => ({
  StarButton: () => null,
  useStar: () => ({ on: false, label: "", toggle: () => {} }),
}));
vi.mock("../plan/pocket-store", async () => {
  const { accountsFrom } = await import("@/data/accounts-data");
  return {
    usePocketData: () => local.snapshot,
    usePocketAccounts: (data: LocalData | null) => accountsFrom(data, true),
    retryOpen: local.retryOpen,
  };
});
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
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
  usePendingDone: (rows: unknown[] = []) => ({
    rows,
    busy: new Set(),
    confirming: new Set(),
    done: () => {},
  }),
}));
vi.mock("./usePendingIgnore", () => ({
  usePendingIgnore: () => ({
    ignore: () => {},
    generation: () => 0,
  }),
}));

const { ComptesScreen } = await import("./ComptesScreen");

function show(snapshot: Snapshot) {
  local.snapshot = snapshot;
  return render(<ComptesScreen />);
}

const skeleton = (tree: ReturnType<typeof render>) =>
  tree.nodes.some((n) => n.props.accessibilityLabel === "Chargement…");

describe("Comptes before its first data", () => {
  beforeEach(() => local.retryOpen.mockClear());

  it("shows skeleton rows while the local store opens", () => {
    const tree = show({ data: null, loading: true, failed: false });
    expect(skeleton(tree)).toBe(true);
    expect(tree.nodes.some((n) => n.props.testID === "empty-error")).toBe(
      false,
    );
  });

  it("says so and offers Réessayer when the store couldn't open", () => {
    const tree = show({ data: null, loading: false, failed: true });
    expect(skeleton(tree)).toBe(false);
    expect(tree.nodes.some((n) => n.props.testID === "empty-error")).toBe(true);
    tree.text("Impossible de charger cette partie.");
    const retry = tree.parentOf(tree.text("Réessayer"));
    (retry.props.onPress as () => void)();
    expect(local.retryOpen).toHaveBeenCalledOnce();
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
    const all = texts(show({ data: seed(), loading: false, failed: false }));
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
        failed: false,
      }),
    );
    expect(all.some((t) => t.startsWith("pot:"))).toBe(false);
    const empty = all.indexOf("Pas encore de poche");
    expect(empty).toBeGreaterThan(all.indexOf("account:Espèces"));
    expect(empty).toBeLessThan(all.indexOf("title:Prêts"));
    expect(all).not.toContain("button:Créer une poche");
  });
});
