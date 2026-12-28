// Rapports on Android (D14.2): opened from Plan as a view of the tab, the
// lock's pocket, four bars, what wasn't planned and Prévoir, read from the
// local store (the example world on 10 December 2026: July to November
// closed). Motion parts are mocked to their props: the screen hands the
// bars `plan` levels (450 ms, `reports.month.change-the-breakdown-month`)
// and opens them in place (`Unfold`, `reports.detail…`).
import {
  type CommandInput,
  FAILURE_COPY,
  type IsoDate,
  REPORTS_COPY,
  rapportsView,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapFixture, ids, month } from "@/data/test-fixtures";
import { mount } from "@/test/live-render";
import { render } from "@/test/native-host";
import { changeDiscovery, readDiscovery } from "../discover/device-record";
import { sharedMonth } from "../shared-month";

/** Presses the button that says `label`. */
function pressText(tree: ReturnType<typeof render>, label: string) {
  const text = tree.nodes.find((n) => n.type === "Text" && n.text === label);
  const button = tree.nodes.find((n) => n.id === text?.parent);
  if (!button) throw new Error(`no button: ${label}`);
  (button.props.onPress as () => void)();
}

const local = vi.hoisted(() => ({
  failed: false,
  open: true,
  back: [] as (() => boolean)[],
  reader: [] as Record<string, unknown>[],
  levels: [] as Record<string, unknown>[],
  unfolds: [] as boolean[],
  runs: [] as unknown[],
  snacks: [] as {
    message: string;
    action?: { label: string; onPress: () => void };
  }[],
  reduced: false,
  params: null as Record<string, string> | null,
  slip: null as Record<string, unknown> | null,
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
  useReducedMotion: () => local.reduced,
}));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("expo-clipboard", () => ({}));
vi.mock("expo-router", () => ({
  useFocusEffect: (effect: () => void) => effect(),
  useLocalSearchParams: () =>
    local.params ?? nav.push.mock.lastCall?.[0].params ?? {},

  router: { push: vi.fn(), setParams: vi.fn(), navigate: vi.fn() },
}));
const nav = (await import("expo-router")).router as unknown as {
  push: ReturnType<typeof vi.fn>;
  setParams: ReturnType<typeof vi.fn>;
  navigate: ReturnType<typeof vi.fn>;
};
const state = stateFromWorld(exampleWorld);
const today = "2026-12-10" as IsoDate;
vi.mock("../home/store-data", () => ({
  useStoreData: () => ({ data: bootstrapFixture() }),
  useTodayStore: (build: (s: unknown, today: string) => unknown) =>
    local.open
      ? { data: build(state, today), failed: false }
      : { data: null, failed: local.failed },
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => ({
    getPhase: () => ({ phase: "ready", store: { state } }),
  }),
}));
vi.mock("../plan/local-api", () => ({
  runOn: async (_: unknown, command: unknown) => {
    local.runs.push(command);
    return {};
  },
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({
    show: (s: (typeof local.snacks)[number]) => local.snacks.push(s),
  }),
}));
vi.mock("../system/Refreshable", () => ({
  Refreshable: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/Screen", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    Screen: ({
      title,
      onBack,
      backLabel,
      children,
    }: {
      title: string;
      onBack: () => void;
      backLabel?: string;
      children: ReactNode;
    }) => (
      <View testID="screen" onBack={onBack} backLabel={backLabel}>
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
    Button: ({
      label,
      onPress,
      disabled,
      fullWidth,
    }: {
      label: string;
      onPress: () => void;
      disabled?: boolean;
      fullWidth?: boolean;
    }) => (
      <Pressable onPress={onPress} disabled={disabled} fullWidth={fullWidth}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../system/IconButton", async () => {
  const { Pressable } = await import("@/test/native-host");
  return {
    IconButton: (p: {
      label: string;
      onPress: () => void;
      disabled?: boolean;
    }) => (
      <Pressable
        accessibilityLabel={p.label}
        onPress={p.onPress}
        disabled={p.disabled}
      />
    ),
  };
});
vi.mock("../system/FormSheet", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    FormSheet: (p: {
      title: string;
      action: (close: () => void) => ReactNode;
      children: ReactNode;
    }) => (
      <View testID="sheet">
        <Text>{p.title}</Text>
        {p.children}
        {p.action(() => {})}
      </View>
    ),
  };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("../pocket/EmptyState", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    EmptyState: (p: { title: string; action: ReactNode }) => (
      <View testID="empty">
        <Text>{p.title}</Text>
        {p.action}
      </View>
    ),
  };
});
vi.mock("../system/RingPressable", async () => ({
  RingPressable: (await import("@/test/native-host")).Pressable,
}));
vi.mock("../objects/SlantedLevel", () => ({
  SlantedLevel: (p: Record<string, unknown>) => {
    local.levels.push(p);
    return null;
  },
}));
vi.mock("../objects/Unfold", () => ({
  Unfold: ({ open, children }: { open: boolean; children: ReactNode }) => {
    local.unfolds.push(open);
    return open ? children : null;
  },
}));
vi.mock("../objects/Pocket", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Pocket: (p: { slips: ReactNode; pages: { content: ReactNode }[] }) => (
      <View testID="pocket">
        {p.slips}
        {p.pages[0]?.content}
      </View>
    ),
  };
});
vi.mock("../discover/DiscoveryMouth", () => ({
  DiscoveryMouth: (p: Record<string, unknown>) => {
    local.slip = p;
    return null;
  },
}));
vi.mock("../ahead/Forecast", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Reader: (p: Record<string, unknown> & { children: ReactNode }) => {
      local.reader.push(p);
      return <View testID="reader">{p.children}</View>;
    },
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

vi.mock("react-native-gesture-handler", async () => ({
  GestureHandlerRootView: (await import("@/test/native-host")).View,
}));
vi.mock("@/data/today", () => ({ deviceToday: () => today }));
vi.mock("../activity/ActivitySkeleton", () => ({
  ActivitySkeleton: () => null,
}));
vi.mock("../activity/ActivityChoices", () => ({}));
vi.mock("../activity/ActivityPocketView", () => ({
  ActivityPocketView: () => null,
}));
vi.mock("../activity/TagMenu", () => ({ TagMenu: () => null }));
vi.mock("../activity/useDelete", () => ({ useDelete: () => null }));
vi.mock("../activity/ReturnTint", () => ({ useActivityReturn: () => null }));
vi.mock("../activity/list-items", () => ({ pushMonths: vi.fn() }));
vi.mock("../system/SearchField", async () => ({
  SearchField: (await import("@/test/native-host")).View,
}));
const { default: HistoryRoute } = await import("@/app/activity/history");
const { pushMonths } = await import("../activity/list-items");

const { ReportsScreen, Reports } = await import("./ReportsScreen");
const { PrevoirSheet } = await import("./ReportsUnplanned");
const { reportsRead } = await import("./reports-model");
const read = reportsRead(state, today);
if (!read) throw new Error("no read");

beforeEach(() => {
  local.open = true;
  local.failed = false;
  local.reader = [];
  local.levels = [];
  local.unfolds = [];
  local.runs = [];
  local.snacks = [];
  local.reduced = false;
  local.params = null;
  nav.push.mockClear();
  nav.setParams.mockClear();
  nav.navigate.mockClear();
});

describe("Rapports, opened from Plan", () => {
  it("draws the lock: the pocket over the closed months, the four bars, the foot", () => {
    const tree = render(<ReportsScreen />);
    expect(tree.text(REPORTS_COPY.title).props.testID).toBe("screen-title");
    expect(tree.text("Épargné de juillet à novembre")).toBeDefined();
    for (const name of Object.values(REPORTS_COPY.bars))
      expect(tree.text(name)).toBeDefined();
    expect(
      tree.nodes.some(
        (n) => n.type === "Text" && /dépensés par mois/.test(n.text),
      ),
    ).toBe(true);
    // One reader named Mois, its value spoken from the cents (D9).
    const [reader] = local.reader;
    expect(reader?.label).toBe(REPORTS_COPY.reader);
    expect(reader?.count).toBe(6);
    expect(String(reader?.value)).toMatch(
      /^tous les mois clôturés, 2209 euros 08 épargnés$/,
    );
    // Opening arrives at rest; reading moves the levels over 450 ms (`plan`).
    expect(local.levels.length).toBeGreaterThanOrEqual(4);
    expect(local.levels.every((l) => l.plan === true)).toBe(true);
    // Every bar closed: nothing unfolded.
    expect(local.unfolds.every((open) => open === false)).toBe(true);
  });

  it("speaks each bar from the cents, per month over several months", () => {
    const tree = render(<ReportsScreen />);
    const bars = tree.nodes.filter(
      (n) =>
        n.props.accessibilityRole === "button" &&
        n.props.accessibilityState &&
        /par mois/.test(String(n.props.accessibilityLabel)),
    );
    expect(bars.length).toBeGreaterThanOrEqual(4);
    for (const b of bars) {
      expect(String(b.props.accessibilityLabel)).toMatch(/euros/);
      expect(String(b.props.accessibilityLabel)).not.toMatch(/€/);
    }
  });

  it("goes back to Plan's lines from the arrow and Android Back", () => {
    const tree = render(<ReportsScreen />);
    const screen = tree.nodes.find((n) => n.props.testID === "screen");
    if (!screen) throw new Error("no screen");
    expect(screen.props.backLabel).toBe(REPORTS_COPY.back);
    (screen.props.onBack as () => void)();
    expect(nav.setParams).toHaveBeenCalledWith({ view: "lines" });
    nav.setParams.mockClear();
    expect(local.back.at(-1)?.()).toBe(true);
    expect(nav.setParams).toHaveBeenCalledWith({ view: "lines" });
  });

  it("reads a month: the pocket, × back to all, the bars' order kept, Pas prévu", () => {
    const october = read.bundle.months.findIndex((m) => m.month === "2026-10");
    const tree = render(<Reports read={read} initial={october} />);
    expect(tree.text("Épargné en octobre")).toBeDefined();
    const clear = tree.nodes.find(
      (n) => n.props.accessibilityLabel === REPORTS_COPY.backToAll,
    );
    expect(clear).toBeDefined();
    expect(local.reader.at(-1)?.index).toBe(october);
    const all = rapportsView(read.bundle.months, null).bars.map((b) => b.bar);
    const names: string[] = all.map((b) => REPORTS_COPY.bars[b]);
    const seen = tree.nodes
      .filter((n) => n.type === "Text" && names.includes(n.text))
      .map((n) => n.text);
    expect(seen).toEqual(names);
    expect(
      tree.nodes.some(
        (n) => n.type === "Text" && n.text === REPORTS_COPY.unplannedTitle,
      ),
    ).toBe(false);
  });

  it.each(["fixed", "everyday", "unplanned", "saved"] as const)(
    "opens only %s transactions, scoped to the month only while reading it",
    (bar) => {
      const months = read.bundle.months;
      const october = months.findIndex((m) => m.month === "2026-10");
      const lines = [
        ...new Set(
          months.flatMap((m) =>
            m.lines.filter((l) => l.bar === bar).map((l) => l.lineId),
          ),
        ),
      ];
      sharedMonth.set(month("2026-08"));
      for (const initial of [october, null]) {
        const tree = render(
          <Reports read={read} initial={initial} openBar={bar} />,
        );
        pressText(
          tree,
          initial === null
            ? REPORTS_COPY.seeOperations
            : REPORTS_COPY.seeMonth("octobre"),
        );
        expect(nav.push).toHaveBeenLastCalledWith({
          pathname: "/activity/history",
          params: {
            report: bar,
            ...(lines.length ? { lines: lines.join(",") } : {}),
            ...(initial === null ? {} : { month: "2026-10" }),
          },
        });
        expect(sharedMonth.get()).toBe("2026-08");
      }
      expect(nav.navigate).not.toHaveBeenCalled();
    },
  );

  const press = (tree: ReturnType<typeof render>, words: RegExp) => {
    const row = tree.nodes.find(
      (n) =>
        n.props.onPress &&
        (words.test(String(n.props.accessibilityLabel)) ||
          tree.nodes.some(
            (t) =>
              t.type === "Text" &&
              words.test(t.text) &&
              tree.parentOf(t).id === n.id,
          )),
    );
    if (!row) throw new Error(`nothing to press: ${words}`);
    (row.props.onPress as () => void)();
  };
  const indexOf = (key: string) =>
    read.bundle.months.findIndex((m) => m.month === key);

  it("an opened bar's line opens its operations, of the month read or of all (HZ-35)", () => {
    const at = (initial: number | null) =>
      render(<Reports read={read} initial={initial} openBar="everyday" />);
    press(at(indexOf("2026-10")), /^Courses, /);
    expect(nav.push).toHaveBeenLastCalledWith({
      pathname: "/line/[id]",
      params: { id: ids.lines.courses, month: "2026-10" },
    });
    press(at(null), /^Courses, /);
    expect(nav.push).toHaveBeenLastCalledWith({
      pathname: "/activity/history",
      params: { line: ids.lines.courses },
    });
  });

  it("_Restes du mois_ opens the closed month's close, and is only read otherwise (HZ-36)", () => {
    const at = (initial: number | null) =>
      render(<Reports read={read} initial={initial} openBar="saved" />);
    press(at(indexOf("2026-10")), /^Restes du mois, /);
    expect(nav.push).toHaveBeenLastCalledWith({
      pathname: "/close/[month]",
      params: { month: "2026-10" },
    });
    expect(() => press(at(null), /^Restes du mois, /)).toThrow();
  });

  it("a month's purchase and what came late open theirs (HZ-38, HZ-40)", () => {
    const tree = render(<Reports read={read} initial={indexOf("2026-11")} />);
    press(tree, /^(Hors plan|Sans nom)$/);
    expect(nav.push).toHaveBeenLastCalledWith({
      pathname: "/transaction/[id]",
      params: { id: ids.transactions.horsPlanApresCloture },
    });
    press(tree, /ajoutés après la clôture/);
    expect(nav.push).toHaveBeenLastCalledWith({
      pathname: "/after-close/[month]",
      params: { month: "2026-11" },
    });
  });

  it("a closed month's _Voir dans les rapports_ opens it on that month (HZ-76)", () => {
    local.params = { view: "reports", month: "2026-10" };
    const tree = render(<ReportsScreen />);
    expect(tree.text("Épargné en octobre")).toBeDefined();
  });

  it("renders the selected Hors plan history with its name, month and matching rows only", () => {
    const november = read.bundle.months.findIndex((m) => m.month === "2026-11");
    const tree = render(
      <Reports read={read} initial={november} openBar="unplanned" />,
    );
    pressText(tree, REPORTS_COPY.seeMonth("novembre"));
    const history = render(<HistoryRoute />);
    expect(history.text("Hors plan · novembre")).toBeDefined();
    const groups = vi.mocked(pushMonths).mock.lastCall?.[2];
    expect(groups?.map((g) => g.month)).toEqual(["2026-11"]);
    const rows = groups?.flatMap((g) => g.days.flatMap((d) => d.transactions));
    expect(rows?.map((t) => t.id)).toContain(
      ids.transactions.horsPlanApresCloture,
    );
    expect(
      rows?.every(
        (t) => t.lineId === null && ["expense", "refund"].includes(t.type),
      ),
    ).toBe(true);
  });

  it("an opened bar's amount column grows for a month's cents, never wraps them", async () => {
    const { PanelRows } = await import("./ReportsBars");
    const { panelRows } = await import("./reports-model");
    const [row] = panelRows(read, "everyday", month("2026-10"));
    if (!row) throw new Error("no row");
    const tree = render(
      <PanelRows rows={[{ ...row, amount: "1 234,56 €" }]} reading={4} />,
    );
    const amount = tree.text("1 234,56 €");
    const column = tree.nodes.find((n) => n.id === amount.parent);
    expect(column?.style.width).toBeUndefined();
    expect(column?.style.minWidth).toBeGreaterThan(0);
    expect(column?.style.flexShrink).toBe(0);
  });

  it("is blank while the store opens, then says it failed (RA-02)", () => {
    local.open = false;
    local.failed = true;
    const tree = render(<ReportsScreen />);
    expect(tree.text(FAILURE_COPY.sentence)).toBeDefined();
  });
});

describe("Prévoir", () => {
  const habit = {
    kind: "oneOff" as const,
    name: null,
    months: 5,
    count: 15,
    total: 219000,
    perMonth: 43800,
    step: 1000,
    suggested: 44000,
    purchases: [],
  };

  it("cannot submit a draft once another device has scheduled it", () => {
    const tree = render(
      <PrevoirSheet
        habit={habit}
        read={read}
        onClose={() => {}}
        available={false}
      />,
    );
    expect(tree.nodes.some((n) => n.text === REPORTS_COPY.addToPlan)).toBe(
      false,
    );
    expect(local.runs).toHaveLength(0);
  });

  it("the figure is a button that turns into the amount typed (HZ-42)", () => {
    const tree = render(
      <PrevoirSheet habit={habit} read={read} onClose={() => {}} available />,
    );
    const figure = tree.nodes.find(
      (n) => n.type === "Text" && /^440.€$/.test(n.text),
    );
    if (!figure) throw new Error("no figure");
    let up = tree.parentOf(figure);
    while (up && !up.props.onPress) up = tree.parentOf(up);
    expect(up.props.accessibilityRole).toBe("button");
  });

  it("says the margin it leaves, adds the surprises line and undoes it", async () => {
    const tree = render(
      <PrevoirSheet habit={habit} read={read} onClose={() => {}} available />,
    );
    expect(tree.text(REPORTS_COPY.planOneOffsTitle)).toBeDefined();
    expect(
      tree.nodes
        .find(
          (n) => n.type === "Text" && /^Ta marge prévue passe de /.test(n.text),
        )
        ?.text.replace(/\s/g, " "),
    ).toBe("Ta marge prévue passe de 582,35 € à 142,35 €.");
    expect(tree.text(REPORTS_COPY.perMonthFrom("janvier"))).toBeDefined();
    expect(
      tree.nodes.some(
        (n) => n.type === "Text" && /^Ta marge prévue passe de /.test(n.text),
      ),
    ).toBe(true);
    for (const label of [REPORTS_COPY.less, REPORTS_COPY.more])
      expect(tree.nodes.some((n) => n.props.accessibilityLabel === label)).toBe(
        true,
      );
    const add = tree.parentOf(tree.text(REPORTS_COPY.addToPlan));
    expect(add.props.fullWidth).toBe(true);
    expect(tree.parentOf(add).style).toMatchObject({ width: "100%" });
    await (add.props.onPress as () => Promise<void>)();
    await Promise.resolve();
    const write = local.runs[0] as Extract<
      CommandInput,
      { type: "line.create" }
    >;
    expect(write).toMatchObject({
      type: "line.create",
      body: {
        name: REPORTS_COPY.surprisesLine,
        amount: 44000,
        startMonth: "2027-01",
        catchesUnplanned: true,
        groupId: read.groupId,
      },
    });
    expect(local.runs).toHaveLength(1);
    const snack = local.snacks[0];
    expect(snack?.message).toMatch(/^Imprévus, 440.€ par mois dès janvier$/);
    expect(snack?.action?.label).toBe(REPORTS_COPY.undo);
    snack?.action?.onPress();
    await Promise.resolve();
    expect(local.runs[1]).toEqual({ type: "line.delete", id: write.body.id });
    expect(local.runs).toHaveLength(2);
  });
});

it("is kept as opened; a month read is two months compared", async () => {
  changeDiscovery((r) => ({ ...r, tried: [] }));
  const root = await mount(<ReportsScreen />);
  expect(readDiscovery().tried).toEqual(["reports"]);
  expect(local.slip).toMatchObject({ screen: "reports" });
  const { done } = local.reader.at(-1) as { done: () => void };
  done();
  expect(readDiscovery().tried).toEqual(["reports", "compare"]);
  await root.unmount();
});
