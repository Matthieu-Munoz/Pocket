// Plan's À venir segment (ahead.md § Android layout: coming months,
// § States): the title row with no month strip, the segment on _À venir_,
// _Les mois à venir_ and its pencil subtitle, 12 rows from the cache (offline
// too); 12 skeleton rows before the first data; the empty state with no plan.
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapFixture } from "@/data/test-fixtures";
import type { LocalData } from "@/data/view";
import { render, type Tree } from "@/test/native-host";

const local = vi.hoisted(() => ({
  data: null as unknown,
  online: true,
  open: vi.fn(),
}));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return { default: { View } };
});
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("./view-switch", () => ({
  takeViewSwitch: () => 0,
  viewEntering: () => undefined,
}));
vi.mock("expo-router", () => ({
  router: { push: vi.fn(), setParams: vi.fn() },
}));
// The local store holds the example world; `local.data` stands for what the
// screen has read (null: not open yet; no lines: no plan).
vi.mock("../home/store-data", async () => {
  const { exampleWorld } = await import(
    "@pocket/shared/fixtures/example-world"
  );
  const { stateFromWorld } = await import(
    "@pocket/shared/fixtures/state-from-world"
  );
  const state = stateFromWorld(exampleWorld);
  return {
    useStoreData: () => ({
      data: local.data,
      loading: !local.data,
      error: null,
    }),
    useTodayBundle: (build: (s: unknown, today: string) => unknown) => {
      const data = local.data as { lines: unknown[] } | null;
      if (!data) return null;
      return data.lines.length === 0 ? null : build(state, "2026-12-10");
    },
  };
});
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../plan/useOnline", () => ({ useOnline: () => local.online }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../plan/OverflowMenu", () => ({
  BAR_MENU_ANCHOR: {},
  OverflowMenu: () => null,
}));
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
// Pull to refresh is Compose's: its children render as they are.
vi.mock("../system/Refreshable", () => ({
  Refreshable: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/Screen", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    Screen: ({ title, children }: { title: string; children: ReactNode }) => (
      <View testID="screen">
        <Text testID="screen-title">{title}</Text>
        {children}
      </View>
    ),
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
vi.mock("./PlanViewSegment", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PlanViewSegment: ({ value }: { value: string }) => (
      <View testID={`segment-${value}`} />
    ),
  };
});
vi.mock("./ComingMonthRow", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    ComingMonthRow: (p: {
      row: { month: string; title: string };
      onOpen: (m: string) => void;
    }) => (
      <Pressable testID="coming-row" onPress={() => p.onOpen(p.row.month)}>
        <Text>{p.row.title}</Text>
      </Pressable>
    ),
  };
});
vi.mock("./open-month", () => ({ openComingMonth: local.open }));

const { AheadScreen } = await import("./AheadScreen");
const { themeFor } = await import("../theme-map");

const rows = (tree: Tree) =>
  tree.nodes.filter((n) => n.props.testID === "coming-row");
const has = (tree: Tree, id: string) =>
  tree.nodes.some((n) => n.props.testID === id);

describe("Plan, À venir", () => {
  beforeEach(() => {
    local.online = true;
    local.open.mockClear();
  });

  it("shows the segment on À venir, the title and the 12 coming months", () => {
    local.data = bootstrapFixture() as LocalData;
    const tree = render(<AheadScreen />);
    expect(tree.text("Plan").props.testID).toBe("screen-title");
    expect(has(tree, "segment-ahead")).toBe(true);
    expect(tree.text("Les mois à venir").props.accessibilityRole).toBe(
      "header",
    );
    expect(tree.text("Calculés à partir du plan.").style.color).toBe(
      themeFor("light").pocket.pencil,
    );
    expect(rows(tree)).toHaveLength(12);
    expect(tree.text("Janvier 2027")).toBeDefined();
    expect(tree.text("Décembre 2027")).toBeDefined();
  });

  it("works offline: the same list from the cache", () => {
    local.data = bootstrapFixture() as LocalData;
    local.online = false;
    expect(rows(render(<AheadScreen />))).toHaveLength(12);
  });

  it("a row opens its month on Home", () => {
    local.data = bootstrapFixture() as LocalData;
    const [first] = rows(render(<AheadScreen />));
    if (!first) throw new Error("no row");
    (first.props.onPress as () => void)();
    expect(local.open).toHaveBeenCalledWith("2027-01");
  });

  it("shows 12 skeleton rows before the first data", () => {
    local.data = null;
    const tree = render(<AheadScreen />);
    const skeleton = tree.nodes.find(
      (n) => n.props.accessibilityLabel === "Chargement…",
    );
    expect(skeleton).toBeDefined();
    expect(
      tree.nodes.filter((n) => n.props.testID === "skeleton-row"),
    ).toHaveLength(12);
    expect(has(tree, "segment-ahead")).toBe(true);
  });

  it("with no plan: Rien de prévu pour l’instant and Ajouter une ligne", () => {
    local.data = { ...(bootstrapFixture() as LocalData), lines: [] };
    const tree = render(<AheadScreen />);
    expect(has(tree, "empty-calendar_view_month")).toBe(true);
    expect(tree.text("Rien de prévu pour l’instant")).toBeDefined();
    expect(tree.text("Ajouter une ligne")).toBeDefined();
    expect(rows(tree)).toHaveLength(0);
  });
});
