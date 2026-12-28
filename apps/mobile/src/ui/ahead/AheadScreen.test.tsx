import {
  FAILURE_COPY,
  type Line,
  type MonthKey,
  OUTLOOK_COPY,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapFixture } from "@/data/test-fixtures";
import type { LocalData } from "@/data/view";
import { live, mount } from "@/test/live-render";
import { device, render, type Tree } from "@/test/native-host";
import { changeDiscovery, readDiscovery } from "../discover/device-record";

const local = vi.hoisted(() => ({
  data: null as unknown,
  /** Lines added to the example world. */
  lines: [] as unknown[],
  online: true,
  failed: false,
  open: vi.fn(),
  back: [] as (() => boolean)[],
  tickets: [] as Record<string, unknown>[],
  reader: [] as string[],
  boxes: [] as Record<string, unknown>[],
  months: {} as Record<string, unknown>,
  line: vi.fn(),
  pot: vi.fn(),
  slip: null as Record<string, unknown> | null,
  sheet: null as string | null,
}));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    BackHandler: {
      addEventListener: (_: string, listener: () => boolean) => {
        local.back.push(listener);
        return { remove() {} };
      },
    },
  })),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    useSharedValue: (value: number) => ({ value }),
    useAnimatedStyle: (fn: () => unknown) => fn(),
    withSpring: (n: number) => n,
    withTiming: (n: number) => n,
    withDelay: (_: number, n: number) => n,
    Easing: { bezier: () => () => 0 },
    ReduceMotion: { Never: "never" },
  };
});
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("./view-switch", () => ({
  takeViewSwitch: () => 0,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("expo-router", () => ({
  useFocusEffect: (effect: () => void) => effect(),
  router: { push: vi.fn(), setParams: vi.fn(), navigate: vi.fn() },
}));
const nav = (await import("expo-router")).router as unknown as {
  setParams: ReturnType<typeof vi.fn>;
  navigate: ReturnType<typeof vi.fn>;
};
vi.mock("../objects/Ticket", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Ticket: (p: Record<string, unknown>) => {
      local.tickets.push(p);
      return <View testID="ticket" />;
    },
  };
});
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
  const withLines = () =>
    local.lines.length === 0
      ? state
      : stateFromWorld({
          ...exampleWorld,
          lines: [...exampleWorld.lines, ...(local.lines as Line[])],
        });
  return {
    useStoreData: () => ({
      data: local.data,
      loading: !local.data,
      error: null,
    }),
    useTodayStore: (build: (s: unknown, today: string) => unknown) => {
      const data = local.data as { lines: unknown[] } | null;
      if (!data) return { data: null, failed: local.failed };
      return {
        data:
          data.lines.length === 0
            ? { kind: "empty" }
            : build(withLines(), "2026-12-10"),
        failed: false,
      };
    },
  };
});
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../plan/useOnline", () => ({ useOnline: () => local.online }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/OverflowMenu", () => ({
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
    EmptyState: (p: { variant: string; title: string; action: ReactNode }) => (
      <View testID={`empty-${p.variant}`}>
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

vi.mock("../system/SelectMenu", () => ({
  SelectMenu: (p: Record<string, unknown>) => {
    local.months = p;
    return null;
  },
}));
vi.mock("../accounts/routes", () => ({
  openLineEditor: local.line,
  openPot: local.pot,
  openNewAccount: vi.fn(),
  loanRoute: (id: string) => ({ pathname: "/accounts", params: { loan: id } }),
}));
vi.mock("../objects/AmountEntry", () => ({ AmountEntry: () => null }));
vi.mock("../objects/SheetKeypad", () => ({
  SheetKeypad: () => null,
  useKeypadAmount: () => ({ cents: null, helper: null, press() {} }),
}));
vi.mock("../system/FormSheet", () => ({
  FormSheet: (p: { title: string }) => {
    local.sheet = p.title;
    return null;
  },
}));
vi.mock("../system/TextField", () => ({ TextField: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/Pressable", async () => ({
  ScrollPress: (await import("@/test/native-host")).View,
}));
vi.mock("../system/RingPressable", async () => ({
  RingPressable: (await import("@/test/native-host")).Pressable,
}));
vi.mock("../discover/DiscoveryMouth", () => ({
  DiscoveryMouth: (p: Record<string, unknown>) => {
    local.slip = p;
    return null;
  },
}));
vi.mock("./Forecast", async () => {
  const { Pressable, Text, View } = await import("@/test/native-host");
  return {
    ring: {},
    style: {},
    useFutureSave: () => ({ save() {}, busy: false, error: "" }),
    Reader: ({
      label,
      box,
    }: {
      label: string;
      box?: Record<string, unknown>;
    }) => {
      local.reader.push(label);
      local.boxes.push(box ?? {});
      return null;
    },
    ForecastPocket: ({
      chart,
      discovery,
    }: {
      chart: { label: string };
      discovery?: (figure: unknown) => ReactNode;
    }) => (
      <>
        {discovery?.({ current: null })}
        <Text>{chart.label}</Text>
      </>
    ),
    ForecastBar: ({
      name,
      onPress,
      children,
    }: {
      name: string;
      onPress: () => void;
      children: ReactNode;
    }) => (
      <View>
        <Pressable testID="forecast-row" onPress={onPress}>
          <Text>{name}</Text>
        </Pressable>
        {children}
      </View>
    ),
  };
});
vi.mock("../shared-month", () => ({ sharedMonth: { set: local.open } }));
const { AheadScreen, AheadSkeleton } = await import("./AheadScreen");

// A ticket with a sheet (Home's) still has to answer _Valider_; one without
// needs no `onChoice` (RA-04). Checked by the type checker.
type TicketProps = import("../objects/Ticket").TicketProps;
const face = {
  name: "Taxe",
  icon: "home",
  color: "lilas",
  amount: "520 €",
  spoken: "Taxe",
} as const;
const typeChecks: TicketProps[] = [
  { view: face, date: null, onPress() {} },
  // @ts-expect-error a ticket with a sheet needs its onChoice
  {
    view: {
      ...face,
      sheet: { title: "", day: "", account: null, choices: [] },
    },
    date: null,
    onPress() {},
  },
];
const rows = (tree: Tree) =>
  tree.nodes.filter((n) => n.props.testID === "forecast-row");
const has = (tree: Tree, id: string) =>
  tree.nodes.some((n) => n.props.testID === id);

describe("Plan, À venir", () => {
  beforeEach(() => {
    local.online = true;
    local.open.mockClear();
  });

  it("shows the cumulative pocket, all future months and the shared timeline", () => {
    local.data = bootstrapFixture() as LocalData;
    const tree = render(<AheadScreen />);
    expect(tree.text("À venir").props.testID).toBe("screen-title");
    expect(tree.text("De côté fin décembre 2027")).toBeDefined();
    expect(tree.text("Ligne par ligne")).toBeDefined();
    expect(rows(tree)).toHaveLength(12);
  });
  it("works offline: the same list from the cache", () => {
    local.data = bootstrapFixture() as LocalData;
    local.online = false;
    expect(rows(render(<AheadScreen />))).toHaveLength(12);
  });

  it("the bar expands locally and the explicit action chooses Plan's month", () => {
    local.data = bootstrapFixture() as LocalData;
    const tree = render(<AheadScreen />);
    const first = rows(tree)[0];
    if (!first) throw Error();
    (first.props.onPress as () => void)();
    expect(local.open).not.toHaveBeenCalled();
    expect(tree.text("Ouvrir le plan de janvier")).toBeDefined();
  });
  it("is blank under 300 ms, then shows 12 skeleton rows", () => {
    local.data = null;
    expect(rows(render(<AheadScreen />))).toHaveLength(0);
    const tree = render(<AheadSkeleton />);
    const skeleton = tree.nodes.find(
      (n) => n.props.accessibilityLabel === "Chargement…",
    );
    expect(skeleton).toBeDefined();
    expect(
      tree.nodes.filter((n) => n.props.testID === "skeleton-row"),
    ).toHaveLength(12);
  });

  it("says the store failed, with Réessayer, never a skeleton for ever (RA-02)", () => {
    local.data = null;
    local.failed = true;
    const tree = render(<AheadScreen />);
    local.failed = false;
    expect(tree.text(FAILURE_COPY.sentence)).toBeDefined();
    expect(tree.nodes.some((n) => n.props.testID === "skeleton-row")).toBe(
      false,
    );
  });

  it("with no plan: the lock's sentence and Ouvrir le plan (RC13)", () => {
    local.data = { ...(bootstrapFixture() as LocalData), lines: [] };
    const tree = render(<AheadScreen />);
    expect(has(tree, "empty-lock")).toBe(true);
    expect(tree.text(OUTLOOK_COPY.empty)).toBeDefined();
    expect(rows(tree)).toHaveLength(0);
    nav.setParams.mockClear();
    const open = tree.parentOf(tree.text(OUTLOOK_COPY.openPlan));
    (open.props.onPress as () => void)();
    expect(nav.setParams).toHaveBeenCalledWith({
      view: "lines",
      projection: undefined,
    });
  });

  it("draws Ce qui change with Home's tickets: day large, month small, why (RA-04)", () => {
    local.data = bootstrapFixture() as LocalData;
    local.tickets = [];
    const tree = render(<AheadScreen />);
    expect(local.tickets.length).toBeGreaterThan(0);
    // Right in the strip, which stretches each to the tallest.
    const first = tree.nodes.find((n) => n.props.testID === "ticket");
    if (!first) throw new Error("no ticket");
    expect(tree.parentOf(first).props.horizontal).toBe(true);
    const reasons = Object.values(OUTLOOK_COPY.reasons) as string[];
    for (const t of local.tickets) {
      const date = t.date as { number: string; small: string };
      expect(date.number).toMatch(/^(1er|\d{1,2})$/);
      expect(date.small).not.toMatch(/\d/);
      expect(reasons).toContain(t.reason);
      expect(t.onChoice).toBeUndefined();
      expect(String((t.view as { spoken: string }).spoken)).toMatch(/euros/);
    }
  });

  it("a purchase with no date says its month in the day's place, spoken too", () => {
    const data = bootstrapFixture() as LocalData;
    const like = data.lines.find((l) => l.kind === "spending");
    if (!like) throw new Error("setup");
    const barber = {
      ...like,
      id: "0193a5b2-7c00-7000-8000-00000000cc11" as typeof like.id,
      name: "Barbier",
      amount: 2500,
      frequency: "once" as const,
      weekDay: null,
      rollover: false,
      anchorMonth: "2027-01" as MonthKey,
      startMonth: "2027-01" as MonthKey,
      endMonth: null,
      undated: true,
    };
    local.data = data;
    local.lines = [barber];
    local.tickets = [];
    render(<AheadScreen />);
    local.lines = [];
    const mine = local.tickets.find(
      (t) => (t.view as { name: string }).name === "Barbier",
    );
    expect(mine).toMatchObject({
      date: { number: null, small: "en janvier" },
      reason: "sans date fixe",
    });
    expect(mine?.view).toHaveProperty(
      "spoken",
      "Barbier, 25 euros prévus, en janvier 2027, sans date fixe",
    );
  });

  it("ends each month with the shared sentence, a zero part left out (AP-12)", () => {
    local.data = bootstrapFixture() as LocalData;
    const tree = render(<AheadScreen />);
    const ends = tree.nodes.filter(
      (n) =>
        n.type === "Text" &&
        String(n.props.accessibilityLabel ?? "").startsWith(
          `${OUTLOOK_COPY.endOfMonth}\u00a0: `,
        ),
    );
    expect(ends.length).toBeGreaterThan(0);
    // Its amounts read in words from the cents (D9), never the shown `€`.
    for (const end of ends)
      expect(String(end.props.accessibilityLabel)).not.toMatch(/€|\u202f/);
    expect(
      tree.nodes.some((n) =>
        /À la fin du mois ·/.test(String(n.props.children)),
      ),
    ).toBe(false);
  });

  it("lets À venir's tickets go without onChoice, Home's not (types)", () => {
    expect(typeChecks).toHaveLength(2);
  });

  it("sets each line's icon the lock's 6 dp from its name (Ligne par ligne)", () => {
    local.data = bootstrapFixture() as LocalData;
    const names = render(<AheadScreen />).nodes.filter(
      (n) => n.props.testID === "ahead-line-name",
    );
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(n.style.gap).toBe(space["1half"]);
  });

  it("wraps a long line name whole, never cut (FY-01)", () => {
    local.data = bootstrapFixture() as LocalData;
    const tree = render(<AheadScreen />);
    const boxes = tree.nodes.filter(
      (n) => n.props.testID === "ahead-line-name",
    );
    expect(boxes.length).toBeGreaterThan(0);
    for (const box of boxes) {
      const name = tree.nodes.find(
        (n) => n.parent === box.id && n.type === "Text",
      );
      expect(name).toBeDefined();
      expect(name?.props.numberOfLines).toBeUndefined();
    }
  });

  it("names the lines' month reader as the lock does", () => {
    local.data = bootstrapFixture() as LocalData;
    local.reader = [];
    render(<AheadScreen />);
    expect(local.reader).toContain(OUTLOOK_COPY.linesMonth);
  });

  // D14.5 on Android: at 200 % font the three columns crushed the names and
  // amounts. From `stacksAt` each line is its name and amount over a
  // full-width strip, and the month reader is its own track above them, a
  // still outline marking the month on each strip.
  describe("Ligne par ligne at large text (D14.5)", () => {
    const lines = (scale: number) => {
      device.fontScale = scale;
      local.data = bootstrapFixture() as LocalData;
      local.reader = [];
      local.boxes = [];
      const tree = render(<AheadScreen />);
      device.fontScale = 1;
      const box = local.boxes[local.reader.indexOf(OUTLOOK_COPY.linesMonth)];
      return { tree, box };
    };

    it("keeps the three columns and the reader over the strips at 100 %", () => {
      const { tree, box } = lines(1);
      expect(box?.position).toBe("absolute");
      const names = tree.nodes.filter(
        (n) => n.props.testID === "ahead-line-name",
      );
      for (const n of names) expect(n.style.width).toBe("31%");
      expect(has(tree, "ahead-line-marker")).toBe(false);
    });

    it("stacks name and amount over a full-width strip at 200 %", () => {
      const { tree, box } = lines(2);
      expect(box?.position).toBeUndefined();
      const names = tree.nodes.filter(
        (n) => n.props.testID === "ahead-line-name",
      );
      expect(names.length).toBeGreaterThan(0);
      for (const n of names) {
        expect(n.style.width).toBeUndefined();
        expect(n.style.flex).toBe(1);
      }
      const strips = tree.nodes.filter(
        (n) => n.props.testID === "ahead-line-strip",
      );
      expect(strips).toHaveLength(names.length);
      for (const st of strips) expect(st.style.width).toBe("100%");
      const markers = tree.nodes.filter(
        (n) => n.props.testID === "ahead-line-marker",
      );
      expect(markers).toHaveLength(names.length);
      for (const m of markers) expect(m.props.pointerEvents).toBe("none");
    });
  });

  it("Ligne par ligne: a line opens its editor, the month's words their list (HZ-12, HZ-17)", () => {
    local.data = bootstrapFixture() as LocalData;
    const tree = render(<AheadScreen />);
    const own = tree.nodes.find(
      (n) =>
        n.props.testID === "ahead-line-name" &&
        n.props.onPress &&
        !n.props.accessibilityState,
    );
    if (!own) throw new Error("no line of its own");
    (own.props.onPress as () => void)();
    expect(local.line).toHaveBeenCalledWith(expect.any(String), "2026-12");
    const words = tree.nodes.find((n) => n.props.testID === "ahead-line-month");
    expect(words?.props.accessibilityLabel).toMatch(/^Mois, /);
    expect(local.months.value).toBe("2026-12");
    expect((local.months.options as unknown[]).length).toBeGreaterThan(12);
  });

  it("widens the projection line's amount (Voyage : 1 800 € de côté)", async () => {
    const { exampleIds } = await import(
      "@pocket/shared/fixtures/example-world"
    );
    local.data = bootstrapFixture() as LocalData;
    // The native-host guard throws on an unwidened amount of four digits.
    const tree = render(<AheadScreen projection={exampleIds.pots.voyage} />);
    expect(
      tree.nodes.some((n) => n.type === "Text" && n.text.startsWith("Voyage")),
    ).toBe(true);
  });

  it("Android Back from a projection opened on Comptes returns to Comptes (AP-14)", async () => {
    const { openProjection } = await import("./open-month");
    local.data = bootstrapFixture() as LocalData;
    openProjection("pot-1");
    local.back = [];
    render(<AheadScreen projection="pot-1" />);
    nav.navigate.mockClear();
    expect(local.back.at(-1)?.()).toBe(true);
    expect(nav.navigate).toHaveBeenCalledWith("/accounts");
  });
});

it("is kept as opened, and its discovery slip opens _Prévoir un projet_", async () => {
  changeDiscovery((r) => ({ ...r, tried: [] }));
  local.data = bootstrapFixture() as LocalData;
  local.slip = null;
  const root = await mount(<AheadScreen />);
  expect(readDiscovery().tried).toEqual(["upcoming"]);
  expect(local.slip).toMatchObject({ screen: "upcoming" });
  await live(() => (local.slip as unknown as { onOpen: () => void }).onOpen());
  expect(local.sheet).toBe(OUTLOOK_COPY.projectTitle);
  // Opened, not tried yet.
  expect(readDiscovery().tried).toEqual(["upcoming"]);
  await root.unmount();
});
