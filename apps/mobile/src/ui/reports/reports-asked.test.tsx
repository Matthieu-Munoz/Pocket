// _Voir dans les rapports_ of a closed month (HZ-76), live: the page opens on
// that month each time it is asked for, whatever was read there meanwhile.
import type { IsoDate, LocalState, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Params = Record<string, string | undefined>;
const page = vi.hoisted(() => ({
  params: {} as Record<string, string | undefined>,
  index: null as number | null,
  read: null as null | ((i: number | null) => void),
}));
const children = (p: { children?: ReactNode }) => p.children;

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    BackHandler: { addEventListener: () => ({ remove() {} }) },
  })),
);
vi.mock("expo-router", () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => page.params,
  router: {
    push: vi.fn(),
    navigate: (to: { params: Params }) => {
      page.params = to.params;
    },
    setParams: (params: Params) => {
      page.params = { ...page.params, ...params };
    },
  },
}));
vi.mock("../home/store-data", () => ({
  useTodayStore: (build: (s: LocalState, today: IsoDate) => unknown) => ({
    data: build(stateFromWorld(exampleWorld), "2026-12-10" as IsoDate),
    failed: false,
  }),
}));
vi.mock("../discover/DiscoveryMouth", () => ({ DiscoveryMouth: () => null }));
vi.mock("../home/line-routes", () => ({ openOperations: vi.fn() }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/Arrive", () => ({ Arrival: children, Arrive: children }));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/Refreshable", () => ({ Refreshable: children }));
vi.mock("../system/Screen", () => ({
  Screen: children,
  ScreenScrollView: children,
}));
vi.mock("../system/SharedAxis", () => ({ SharedAxis: children }));
vi.mock("../system/StoreGate", () => ({
  StoreGate: (p: { data: unknown; children: (d: unknown) => ReactNode }) =>
    p.children(p.data),
}));
vi.mock("../pocket/EmptyState", () => ({ EmptyState: () => null }));
vi.mock("../pocket/MoneyInText", () => ({ MoneyInText: () => null }));
vi.mock("./ReportsBars", () => ({
  PanelRows: () => null,
  ReportsBar: () => null,
  useOneOpen: () => ({ open: null, toggle() {} }),
}));
vi.mock("./ReportsUnplanned", () => ({
  MonthUnplannedSection: () => null,
  PrevoirSheet: () => null,
  SectionTitle: () => null,
  UnplannedSection: () => null,
}));
vi.mock("./ReportsPocket", () => ({
  ReportsPocket: (p: {
    index: number | null;
    read: (i: number | null) => void;
  }) => {
    page.index = p.index;
    page.read = p.read;
    return null;
  },
}));

const { backToPlan, ReportsScreen } = await import("./ReportsScreen");
const { openReports } = await import("./route");

it("asked again for the same month, it leaves what was being read for that month", async () => {
  openReports("2026-11" as MonthKey);
  const root = await mount(<ReportsScreen />);
  const november = page.index;
  expect(november).not.toBeNull();

  // Every month (×), then octobre: each time the close leads back to novembre.
  for (const other of [null, (november ?? 0) - 1]) {
    await live(() => page.read?.(other));
    expect(page.index).toBe(other);
    openReports("2026-11" as MonthKey);
    await root.rerender(<ReportsScreen />);
    expect(page.index).toBe(november);
  }

  // Seen again without being asked (the dock), it keeps what is read.
  await live(() => page.read?.(null));
  await root.rerender(<ReportsScreen />);
  expect(page.index).toBeNull();

  // Back forgets the question: Plan's own link opens every month.
  backToPlan();
  expect(Object.values(page.params).filter(Boolean)).toEqual(["lines"]);
  await root.unmount();
});
