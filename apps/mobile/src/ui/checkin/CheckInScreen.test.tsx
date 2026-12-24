// `/check-in` on Android as locked (D14; cloture-point lock › Point de la
// semaine): the slips by their name, a purchase in front with the everyday
// lines as tiles and _Laisser hors plan_, the balance slip (_Oui_, _Non,
// corriger_, _Plus tard_), the pocket's week with a column a day, _Budget de
// la semaine_ and _La semaine prochaine_; no _Terminer_, × while open, a
// back arrow and _Fait dimanche à 19 h 05_ once done. Static renders on the
// example world, Sunday 13 December 2026.
import {
  FAILURE_COPY,
  type Id,
  type PointBundle,
  type Transaction,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { bootstrapFixture, date, month, tid } from "@/data/test-fixtures";
import type { LocalData } from "@/data/view";
import { device, render, type Tree } from "@/test/native-host";

const local = vi.hoisted(() => ({
  online: true,
  show: vi.fn<(r: { message: string }) => void>(),
}));

vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return {
    ...m.reactNative,
    BackHandler: { addEventListener: () => ({ remove() {} }) },
    AppState: { addEventListener: () => ({ remove() {} }) },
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
  return {
    default: part(),
    Defs: part(),
    Pattern: part(),
    Rect: part(),
    Path: part(),
    G: part(),
  };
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
const store = vi.hoisted(() => ({ failed: false }));
vi.mock("../home/store-data", () => ({
  useStoreData: () => ({ data: null, loading: true, error: null }),
  useTodayStore: () => ({ data: null, failed: store.failed }),
}));
vi.mock("../home/writes", () => ({
  writes: {
    assignLine: vi.fn(async () => ({ previous: {}, queuedOffline: false })),
    undoAssign: vi.fn(),
    keepUnplanned: vi.fn(async () => {}),
    unkeepUnplanned: vi.fn(),
    correctBalance: vi.fn(async () => ({ transactionId: null })),
    deleteTransaction: vi.fn(),
    markCheckInDone: vi.fn(async () => ({ queuedOffline: false })),
  },
}));
vi.mock("@/data/today", async (actual) => ({
  ...(await actual<typeof import("@/data/today")>()),
  deviceToday: () => "2026-12-13",
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: local.show, dismiss: () => {} }),
}));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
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
vi.mock("../activity/OperationMenu", () => ({ OperationMenu: () => null }));
vi.mock("../activity/SwipeRow", () => ({ ROW_MENU: {} }));
vi.mock("../objects/Dashes", () => ({ Dashes: () => null }));
vi.mock("../close/AmountSheet", () => ({ AmountSheet: () => null }));
vi.mock("../objects/Ticket", async () => {
  const { View } = await import("@/test/native-host");
  return { Tickets: () => <View testID="tickets" /> };
});
vi.mock("../objects/SpendingBar", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    SpendingBar: (p: {
      view: { name: string; end: string; spoken: string };
    }) => (
      <View testID="week-bar" accessibilityLabel={p.view.spoken}>
        <Text>{p.view.name}</Text>
        <Text>{p.view.end}</Text>
      </View>
    ),
  };
});
vi.mock("../system/RingPressable", async () => {
  const { Pressable } = await import("@/test/native-host");
  return { RingPressable: Pressable };
});
vi.mock("../plan/pocket-store", () => ({}));
vi.mock("../plan/useOnline", () => ({
  writeErrorMessage: (e: unknown) => String(e),
}));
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
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { CheckInScreen, PointPage } = await import("./CheckInScreen");

const SUNDAY = date("2026-12-13");
const DEC = month("2026-12");

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
const texts = (tree: Tree) => tree.nodes.map((n) => plain(n.text));
const hasText = (tree: Tree, text: string) => texts(tree).includes(text);
const byId = (tree: Tree, id: string) =>
  tree.nodes.filter((n) => n.props.testID === id);

function expense(n: number, fields: Partial<Transaction>): Transaction {
  const at = `${fields.date}T17:00:00.000Z`;
  return {
    id: tid(`e${n}`),
    createdAt: at,
    updatedAt: at,
    type: "expense",
    amount: 0,
    date: SUNDAY,
    accountId: X.accounts.compteCourant,
    countsFor: DEC,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: null,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
    ...fields,
  };
}

const PHARMACIE = expense(1, {
  amount: 740,
  date: date("2026-12-09"),
  name: "Pharmacie",
});
const BOULANGERIE = expense(2, {
  amount: 420,
  date: date("2026-12-12"),
  name: "Boulangerie",
});

function world(): LocalData {
  const b = bootstrapFixture() as LocalData;
  b.transactions = [...b.transactions, PHARMACIE, BOULANGERIE];
  return b;
}

const WEEK = { start: date("2026-12-07"), end: SUNDAY };
const days = [7, 8, 9, 10, 11, 12, 13].map((d) => ({
  date: date(`2026-12-${String(d).padStart(2, "0")}`),
  spent: d === 9 ? 10140 : d === 12 ? 420 : 0,
  unfiled: d === 9 ? 740 : d === 12 ? 420 : 0,
  transactionIds: d === 9 ? [PHARMACIE.id] : d === 12 ? [BOULANGERIE.id] : [],
}));

function bundle(
  over: { done?: boolean; slips?: NonNullable<PointBundle>["slips"] } = {},
): NonNullable<PointBundle> {
  const done = over.done ?? false;
  return {
    done,
    days,
    forecast: 41240,
    perDay: 1875,
    slips: over.slips ?? [
      {
        kind: "purchase",
        transaction: PHARMACIE,
        month: DEC,
        chips: [
          { lineId: X.lines.courses as Id, left: 7820, delta: 740 },
          { lineId: X.lines.sorties as Id, left: -500, delta: 0 },
        ],
      },
      {
        kind: "purchase",
        transaction: BOULANGERIE,
        month: DEC,
        chips: [],
      },
      {
        kind: "balance",
        accountId: X.accounts.compteCourant as Id,
        balance: 128667,
      },
    ],
    review: {
      week: WEEK,
      weeklyLines: [
        { lineId: X.lines.courses as Id, planned: 3500, spent: 3450 },
      ],
      spent: 10560,
      unplanned: [PHARMACIE, BOULANGERIE],
      dueNextWeek: [],
      balanceCheck: {
        accountId: X.accounts.compteCourant as Id,
        balance: 128667,
      },
      monthReminder: {
        month: DEC,
        leftToSpend: 41240,
        forecast: 41240,
        perDay: 1875,
        monthEnd: date("2027-01-04"),
      },
      lateChanges: [],
      straddle: null,
      firstWeek: null,
      doneAt: done ? "2026-12-13T18:05:00.000Z" : null,
    },
  } as NonNullable<PointBundle>;
}

const page = (b = bundle()) =>
  render(<PointPage bundle={b} data={world()} day={SUNDAY} />);

describe("an open week (D14)", () => {
  it("× to leave, the week under the title, no _Terminer_, no step count", () => {
    const tree = page();
    expect(byId(tree, "screen")[0]?.props.navIcon).toBe("close");
    expect(hasText(tree, "Point de la semaine")).toBe(true);
    expect(hasText(tree, "Du 7 au 13 décembre")).toBe(true);
    expect(texts(tree).some((t) => /Terminer|Étape/.test(t))).toBe(false);
  });

  it("the first purchase in front: its name, amount, day; the lines as tiles; _Laisser hors plan_", () => {
    const tree = page();
    expect(byId(tree, "slip-front")).toHaveLength(1);
    expect(hasText(tree, "Mercredi 9, pas dans ton plan")).toBe(true);
    const chips = byId(tree, "point-chip");
    expect(chips.map((c) => plain(String(c.props.accessibilityLabel)))).toEqual(
      ["Courses, reste 78 euros 20", "Sorties, dépassé"],
    );
    expect(hasText(tree, "Laisser hors plan")).toBe(true);
  });

  it("at 2.0 the _Ranger dans_ tiles go one a row, so a line's name and what it has left aren't cut (seen on the emulator)", () => {
    const widths = (scale: number) => {
      device.fontScale = scale;
      const tree = page();
      device.fontScale = 1;
      return byId(tree, "point-chip").map((c) => tree.parentOf(c).style.width);
    };
    expect(widths(1)).toEqual(["50%", "50%"]);
    expect(widths(2)).toEqual(["100%", "100%"]);
  });

  it("the purchase's amount wraps under its name when both don't fit, the name kept whole (Pharmaci/e at 2.0 on the emulator)", () => {
    const tree = page();
    const title = tree.text("Pharmacie");
    expect(tree.parentOf(title).style.flexWrap).toBe("wrap");
  });

  it("the other slips behind, by their name: Boulangerie, Compte courant", () => {
    const tree = page();
    expect(byId(tree, "slip-behind")).toHaveLength(2);
    expect(hasText(tree, "Boulangerie")).toBe(true);
    expect(hasText(tree, "Compte courant")).toBe(true);
  });

  it("the balance in front: _Oui_, _Non, corriger_, _Plus tard_", () => {
    const tree = page(
      bundle({
        slips: [
          {
            kind: "balance",
            accountId: X.accounts.compteCourant as Id,
            balance: 128667,
          },
        ],
      }),
    );
    expect(hasText(tree, "Ta banque affiche ce solde?")).toBe(true);
    expect(hasText(tree, "Oui")).toBe(true);
    expect(hasText(tree, "Non, corriger")).toBe(true);
    expect(hasText(tree, "Plus tard")).toBe(true);
  });

  it("the pocket: a column a day, the yellow key, reste à dépenser and per day, read by TalkBack", () => {
    const tree = page();
    expect(hasText(tree, "Dépensé cette semaine")).toBe(true);
    expect(hasText(tree, "11,60 € à ranger")).toBe(true);
    expect(hasText(tree, "reste à dépenser")).toBe(true);
    expect(hasText(tree, "par jour")).toBe(true);
    const reader = byId(tree, "point-days")[0];
    if (!reader) throw new Error("no reader");
    expect(reader.props.accessibilityRole).toBe("adjustable");
    expect(
      plain((reader.props.accessibilityValue as { text: string }).text),
    ).toBe("toute la semaine, 105 euros 60");
  });

  it("under it: _Budget de la semaine_ with Home's bars, _La semaine prochaine_", () => {
    const tree = page();
    expect(hasText(tree, "Budget de la semaine")).toBe(true);
    expect(byId(tree, "week-bar")[0]?.props.accessibilityLabel).toBe(
      "Courses, 34 euros 50 sur 35 euros, reste 50 centimes",
    );
    expect(hasText(tree, "La semaine prochaine")).toBe(true);
    expect(hasText(tree, "Rien de prévu.")).toBe(true);
  });
});

describe("a week done", () => {
  it("a back arrow, _Fait dimanche à 19 h 05_, the stroke, no slip", () => {
    const tree = page(bundle({ done: true, slips: [] }));
    expect(byId(tree, "screen")[0]?.props.navIcon).toBe("back");
    expect(hasText(tree, "Fait dimanche à 19 h 05")).toBe(true);
    expect(byId(tree, "pocket-stroke")).toHaveLength(1);
    expect(byId(tree, "slip-front")).toHaveLength(0);
  });
});

// RC21: a store that failed says so inside Point's own screen, its close
// button there to leave (not a bare page with no way out).
describe("Point, the store failed", () => {
  it("shows the failure in a Screen with its close button", () => {
    store.failed = true;
    try {
      const tree = render(<CheckInScreen />);
      const [screen] = byId(tree, "screen");
      expect(screen?.props.navIcon).toBe("close");
      expect(hasText(tree, FAILURE_COPY.sentence)).toBe(true);
    } finally {
      store.failed = false;
    }
  });
});
