// `/close/[month]` on Android as locked (D14; month-close.md § As locked,
// § States): loading, not found, month not over, an earlier month open; the
// open month's page (the slips by their name, the front one tall with its
// question and answers, no step count, × to leave; the pocket in pencil while
// a bill waits; where the leftover goes; _Novembre en détail_) and the closed
// month's (a back arrow, _Clôturé le…_, where the money went, _Rouvrir_ in
// the menu). On the example world, today 10 December 2026.
import type { MonthKey } from "@pocket/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapFixture, date, month } from "@/data/test-fixtures";
import type { LocalData } from "@/data/view";
import { render, type Tree } from "@/test/native-host";

const local = vi.hoisted(() => ({
  online: true,
  show: vi.fn<(r: { message: string }) => void>(),
}));

vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return {
    ...m.reactNative,
    BackHandler: { addEventListener: () => ({ remove() {} }) },
  };
});
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  const id = (v: unknown) => v;
  return {
    default: { View, Text, createAnimatedComponent: id },
    Easing: { bezier: () => id },
    ReduceMotion: { Never: "never" },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useAnimatedProps: (fn: () => unknown) => fn(),
    withSpring: id,
    withTiming: id,
    withDelay: (_d: number, v: unknown) => v,
  };
});
vi.mock("react-native-worklets", () => ({
  scheduleOnRN: (fn: (...a: unknown[]) => void, ...a: unknown[]) => fn(...a),
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("react-native-svg", async () => {
  const { View } = await import("@/test/native-host");
  const part = () => (p: { children?: ReactNode }) => <View>{p.children}</View>;
  return { default: part(), Defs: part(), Pattern: part(), Rect: part() };
});
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View } = await import("@/test/native-host");
  return { LoadingIndicator: () => <View testID="loading-indicator" /> };
});
vi.mock("expo-router", () => ({
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    navigate: vi.fn(),
    canGoBack: () => true,
  },
  useFocusEffect: () => {},
  useIsFocused: () => true,
}));
vi.mock("@/data/local-store", () => ({
  useRelaySync: () => ({
    state: local.online ? "idle" : "offline",
    outbox: 0,
    quarantine: 0,
    lastSyncedAt: null,
    error: null,
  }),
  syncLocalNow: vi.fn(() => Promise.resolve()),
}));
vi.mock("../home/store-data", () => ({
  useStoreData: () => ({ data: null, loading: true, error: null }),
  useTodayStore: () => ({ data: null, failed: false }),
}));
vi.mock("../home/writes", () => ({
  writes: {
    closeMonth: vi.fn(),
    reopenMonth: vi.fn(),
    skipDue: vi.fn(),
    undoSkip: vi.fn(),
    validateDue: vi.fn(),
    caughtUp: vi.fn(async () => true),
  },
}));
vi.mock("@/data/today", async (actual) => ({
  ...(await actual<typeof import("@/data/today")>()),
  deviceToday: () => "2026-12-10",
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: local.show }),
}));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/OverflowMenu", async () => {
  const { View, Text, Pressable } = await import("@/test/native-host");
  return {
    BAR_MENU_ANCHOR: {},
    OverflowMenu: (p: {
      groups: { label: string; onPress: () => void }[][];
    }) => (
      <View testID="overflow-menu">
        {p.groups.flat().map((item) => (
          <Pressable key={item.label} testID="menu-item" onPress={item.onPress}>
            <Text>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    ),
  };
});
vi.mock("../system/PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: ({ children }: { children: ReactNode }) => (
      <View testID="pocket-host">{children}</View>
    ),
  };
});
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});
vi.mock("../system/IconButton", async () => {
  const { View } = await import("@/test/native-host");
  return {
    IconButton: (p: { label: string; testID?: string }) => (
      <View testID={p.testID ?? "icon-button"} accessibilityLabel={p.label} />
    ),
  };
});
vi.mock("../system/Checkbox", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    Checkbox: (p: {
      label: string;
      checked: boolean;
      trailing?: ReactNode;
    }) => (
      <View testID="checkbox" checked={p.checked}>
        <Text>{p.label}</Text>
        {p.trailing}
      </View>
    ),
  };
});
vi.mock("../objects/Pocket", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Pocket: (p: { pages: { key: string; content: ReactNode }[] }) => (
      <View testID="pocket">
        {p.pages.map((x) => (
          <View key={x.key}>{x.content}</View>
        ))}
      </View>
    ),
  };
});
vi.mock("../objects/FilledPocket", async () => {
  const { View } = await import("@/test/native-host");
  return { FilledPocketArt: () => <View testID="pot-art" /> };
});
vi.mock("../objects/Dashes", () => ({ Dashes: () => null }));
vi.mock("./AmountSheet", () => ({ AmountSheet: () => null }));
vi.mock("../plan/useOnline", () => ({
  writeErrorMessage: (e: unknown) => String(e),
}));
vi.mock("@/ui/system/ConfirmDialog", () => ({ ConfirmDialog: () => null }));
vi.mock("../system/Screen", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    Screen: (p: {
      title?: string;
      titleContent?: ReactNode;
      actions?: ReactNode;
      navIcon?: string;
      children: ReactNode;
    }) => (
      <View testID="screen" navIcon={p.navIcon ?? "back"}>
        {p.title ? <Text testID="screen-title">{p.title}</Text> : null}
        {p.titleContent}
        {p.actions}
        {p.children}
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
    Button: (p: {
      label: string;
      onPress: () => void;
      disabled?: boolean;
      testID?: string;
      accessibilityLabel?: string;
    }) => (
      <Pressable
        testID={p.testID}
        disabled={p.disabled}
        onPress={p.onPress}
        accessibilityLabel={p.accessibilityLabel}
      >
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../pocket/EmptyState", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    EmptyState: (p: { icon: string; title: string; action?: ReactNode }) => (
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

const { CloseStateView } = await import("./CloseScreen");
const { closeScreenState } = await import("./close-model");

const TODAY = date("2026-12-10");
const NOV = month("2026-11");
const OCT = month("2026-10");

/** French spaces as plain ones, to compare. */
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
const texts = (tree: Tree) => tree.nodes.map((n) => plain(n.text));
const hasText = (tree: Tree, text: string) => texts(tree).includes(text);
const byId = (tree: Tree, id: string) =>
  tree.nodes.find((n) => n.props.testID === id);
const allById = (tree: Tree, id: string) =>
  tree.nodes.filter((n) => n.props.testID === id);

const seed = () => bootstrapFixture() as LocalData;

/** The seed with these months reopened: their carries gone. */
function reopened(...months: MonthKey[]): LocalData {
  const b = seed();
  b.closes = b.closes.map((c) =>
    months.includes(c.month)
      ? { ...c, reopenedAt: "2026-12-09T09:00:00.000Z" }
      : c,
  );
  b.carried = b.carried.filter((c) => !months.includes(c.fromMonth));
  return b;
}

function screen(
  data: LocalData | null,
  param: string,
  edit?: (s: ReturnType<typeof closeScreenState>) => void,
): Tree {
  const state = closeScreenState(data, param, TODAY);
  edit?.(state);
  return render(<CloseStateView state={state} data={data} param={param} />);
}

describe("the route's states", () => {
  beforeEach(() => {
    local.online = true;
  });

  it("loading: the indicator under _Clôturer novembre_", () => {
    const tree = screen(null, NOV);
    expect(tree.text("Clôturer novembre").props.testID).toBe("screen-title");
    expect(byId(tree, "loading-indicator")).toBeDefined();
  });

  it("not a month, or before the first one: not found", () => {
    expect(byId(screen(seed(), "2026-05"), "empty-search_off")).toBeDefined();
    expect(byId(screen(seed(), "novembre"), "empty-search_off")).toBeDefined();
  });

  it("month not over: _Décembre se termine le 4 janvier._, no close action", () => {
    const tree = screen(seed(), "2026-12");
    expect(hasText(tree, "Décembre se termine le 4 janvier.")).toBe(true);
    expect(byId(tree, "close-submit")).toBeUndefined();
    // Back to the one lived (HZ-70).
    expect(hasText(tree, "Voir le mois en cours")).toBe(true);
  });

  it("an earlier month open: _Clôture d’abord octobre._ with _Clôturer octobre_", () => {
    const tree = screen(reopened(OCT, NOV), NOV);
    expect(hasText(tree, "Clôture d’abord octobre.")).toBe(true);
    expect(byId(tree, "close-first")).toBeDefined();
  });
});

/** Novembre open, as the store reads it: 126,40 € left, no bill waiting. */
function openState(over: Record<string, unknown> = {}) {
  const data = reopened(NOV);
  const pot = data.pots[0];
  return {
    data,
    state: {
      kind: "open" as const,
      firstMonth: false,
      pots: pot
        ? [
            {
              id: pot.id,
              name: pot.name,
              balance: 167360,
              available: 167360,
              targetAmount: 300000,
            },
          ]
        : [],
      preview: {
        month: NOV,
        range: { start: date("2026-11-05"), end: date("2026-12-04"), days: 30 },
        income: 258000,
        carriedIn: 0,
        bills: 119168,
        savings: 32917,
        spending: 39070,
        unplanned: 51205,
        unplannedCount: 6,
        leftToSpend: 15640,
        rolloverCarried: 3000,
        leftover: 12640,
        planned: {
          income: 258000,
          bills: 118848,
          savings: 32917,
          spending: 47500,
        },
        lines: [],
        unresolved: [],
        closeFirst: null,
        alreadySent: null,
        lateChange: 0,
        ...over,
      },
    },
  };
}

function openScreen(over: Record<string, unknown> = {}): Tree {
  const { data, state } = openState(over);
  return render(
    <CloseStateView state={state as never} data={data} param={NOV} />,
  );
}

describe("an open month (D14)", () => {
  beforeEach(() => {
    local.online = true;
  });

  it("× while open, the month and its days, no step count, no dock", () => {
    const tree = openScreen();
    expect(byId(tree, "screen")?.props.navIcon).toBe("close");
    expect(hasText(tree, "Clôturer novembre")).toBe(true);
    expect(
      texts(tree).some((t) => /^Du \d+ novembre au \d+ décembre$/.test(t)),
    ).toBe(true);
    expect(texts(tree).some((t) => /Étape/.test(t))).toBe(false);
    expect(hasText(tree, "Continuer")).toBe(false);
  });

  it("the last slip asks where the leftover goes, with _En décembre_ and _Clôturer novembre_", () => {
    const tree = openScreen();
    expect(byId(tree, "slip-front")).toBeDefined();
    expect(hasText(tree, "Où vont les 126,40 €?")).toBe(true);
    expect(byId(tree, "close-pot")).toBeDefined();
    expect(hasText(tree, "Reste de novembre")).toBe(true);
    expect(hasText(tree, "sur 587,35 € de marge prévue")).toBe(true);
    expect(
      texts(tree).some((t) => /^Où (vont|prendre) les .+ ?$/.test(t)),
    ).toBe(true);
    expect(hasText(tree, "En décembre")).toBe(true);
    expect(byId(tree, "close-submit")).toBeDefined();
    expect(byId(tree, "close-detail")).toBeDefined();
    expect(hasText(tree, "Novembre en détail")).toBe(true);
  });

  it("a bill to confirm: its own slip in front, _Valider_, _Autre montant_, _Pas payée en novembre_; the pocket in pencil", () => {
    const tree = openScreen({
      unresolved: [
        {
          lineId: seed().lines.find((l) => l.kind === "bill")?.id,
          kind: "bill",
          month: NOV,
          dueDate: date("2026-11-10"),
          planned: 6800,
          actual: null,
          status: "due",
          automatic: false,
          transactionId: null,
        },
      ],
    });
    const behind = allById(tree, "slip-behind");
    expect(behind.length).toBe(1);
    expect(hasText(tree, "Prévue le 10 novembre, à confirmer")).toBe(true);
    expect(hasText(tree, "Valider 68 €")).toBe(true);
    expect(hasText(tree, "Autre montant")).toBe(true);
    expect(hasText(tree, "Pas payée en novembre")).toBe(true);
    expect(hasText(tree, "Il devrait rester")).toBe(true);
  });

  it("offline: _Clôturer_ waits, saying why", () => {
    local.online = false;
    const tree = openScreen();
    expect(byId(tree, "close-submit")?.props.disabled).toBe(true);
    expect(byId(tree, "close-offline")).toBeDefined();
  });
});

describe("a closed month (D14)", () => {
  it("the same page: a back arrow, _Clôturé le 5 décembre_, the stroke, the detail, _Rouvrir novembre_ in the menu", () => {
    const tree = screen(seed(), NOV);
    expect(byId(tree, "screen")?.props.navIcon).toBe("back");
    expect(hasText(tree, "Novembre")).toBe(true);
    expect(texts(tree).some((t) => /^Clôturé le \d+ décembre$/.test(t))).toBe(
      true,
    );
    expect(byId(tree, "pocket-stroke")).toBeDefined();
    expect(byId(tree, "slip-front")).toBeUndefined();
    expect(hasText(tree, "Rouvrir novembre")).toBe(true);
    expect(hasText(tree, "Voir dans les rapports")).toBe(true);
    expect(byId(tree, "close-more")?.props.accessibilityLabel).toBe(
      "Plus d’actions",
    );
    expect(hasText(tree, "Reste de novembre")).toBe(true);
    expect(byId(tree, "close-submit")).toBeUndefined();
  });

  it("speaks the figure from its cents", () => {
    const tree = screen(seed(), NOV);
    const figure = byId(tree, "close-figure");
    expect(plain(String(figure?.props.accessibilityLabel))).toMatch(
      /^Reste de novembre : \d+ euros( \d\d)?\./,
    );
  });
});
