// Every screen root that reads the store says so when the store can't open
// (patterns § Loading, audit RC21, RA-02): the failure sentence and
// _Réessayer_, never a skeleton for ever. Each root wires `failed` its own
// way (`useTodayStore`, `useStoreData`'s error, `usePocketData`, `usePlan`'s
// status, the store's phase), so each is rendered here with the store's
// phase `failed` and nothing read, through its real data hooks. HomeScreen
// and AheadScreen have theirs in their own tests.
import { FAILURE_COPY, type IsoDate } from "@pocket/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { LocalData } from "@/data/view";
import { render } from "@/test/native-host";

// A native module none of these renders reaches: every export a no-op part.
const { anyModule, builder } = vi.hoisted(() => {
  const none = (p?: { children?: unknown }) => p?.children ?? null;
  // Reanimated's layout animation builders: every call chains.
  const builder: Record<string, unknown> = new Proxy(
    {},
    { get: (_t, key) => (key === "then" ? undefined : () => builder) },
  );
  const anyModule = () =>
    new Proxy(
      {},
      {
        has: (_t, key) => key !== "then",
        get: (_t, key) =>
          key === "then" ? undefined : key === "__esModule" ? true : none,
      },
    );
  return { anyModule, builder };
});
// The arrival asks the navigator whether its screen shows; there is none here.
vi.mock("./system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("@expo-google-fonts/material-symbols", () => anyModule());
vi.mock("expo-symbols", () => anyModule());
vi.mock("expo-haptics", () => anyModule());
vi.mock("expo-image", () => anyModule());
vi.mock("expo-network", () => anyModule());
vi.mock("expo-status-bar", () => anyModule());
vi.mock("expo-system-ui", () => anyModule());
vi.mock("expo-linking", () => anyModule());
vi.mock("expo-clipboard", () => anyModule());
vi.mock("expo-secure-store", () => anyModule());
vi.mock("expo-sqlite", () => anyModule());
vi.mock("expo-file-system", () => anyModule());
vi.mock("expo-application", () => anyModule());
vi.mock("expo-device", () => anyModule());
vi.mock("expo-notifications", () => anyModule());
vi.mock("expo-intent-launcher", () => anyModule());
vi.mock("react-native-keyboard-controller", () => anyModule());
vi.mock("./emoji/fluent", () => ({ FLUENT: {} }));
// A session value as the server renderer reads it.
vi.mock("./session-store", async (original) => ({
  ...(await original<typeof import("./session-store")>()),
  useSessionStore: <T,>(store: { get: () => T; set: (v: T) => void }) => [
    store.get(),
    store.set,
  ],
}));
vi.mock("react-native-worklets", () => ({
  runOnUISync: () => undefined,
  scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) =>
    fn(...args),
  scheduleOnUI: (fn: (...args: unknown[]) => void, ...args: unknown[]) =>
    fn(...args),
}));

vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return {
    ...m.reactNative,
    BackHandler: { addEventListener: () => ({ remove() {} }) },
    TextInput: m.View,
    ActivityIndicator: m.View,
    Image: m.View,
    Switch: m.View,
    Modal: m.View,
    KeyboardAvoidingView: m.View,
    SectionList: m.View,
    Linking: { openURL: () => Promise.resolve() },
    Dimensions: { get: () => ({ ...m.device }) },
    Keyboard: { dismiss() {}, addListener: () => ({ remove() {} }) },
    FlatList: m.View,
    Animated: { View: m.View, Value: class {}, event: () => () => {} },
    AppState: { addEventListener: () => ({ remove() {} }) },
    findNodeHandle: () => null,
    PixelRatio: { roundToNearestPixel: (n: number) => n },
    I18nManager: { isRTL: false },
  };
});
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  const id = (v: unknown) => v;
  return {
    default: { View, Text, ScrollView: View, createAnimatedComponent: id },
    Easing: { bezier: () => id, linear: id, out: id, in: id },
    ReduceMotion: { Never: "never", System: "system" },
    FadeIn: builder,
    FadeOut: builder,
    LinearTransition: builder,
    Layout: builder,
    useSharedValue: (value: unknown) => ({
      value,
      get: () => value,
      set() {},
    }),
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useAnimatedRef: () => ({ current: null }),
    useAnimatedReaction: () => {},
    useDerivedValue: (fn: () => unknown) => ({ value: fn(), get: fn }),
    useAnimatedScrollHandler: () => () => {},
    useScrollViewOffset: () => ({ value: 0, get: () => 0 }),
    withSpring: id,
    withTiming: id,
    withDelay: (_d: number, v: unknown) => v,
    withSequence: (...v: unknown[]) => v.at(-1),
    runOnJS: (fn: unknown) => fn,
    runOnUI: (fn: unknown) => fn,
    interpolate: () => 0,
    interpolateColor: () => "transparent",
  };
});
vi.mock("react-native-gesture-handler", async () => {
  const { View } = await import("@/test/native-host");
  const chain: Record<string, unknown> = new Proxy(
    {},
    { get: (_t, key) => (key === "then" ? undefined : () => chain) },
  );
  return {
    GestureHandlerRootView: ({ children }: { children: ReactNode }) => children,
    GestureDetector: ({ children }: { children: ReactNode }) => children,
    Gesture: chain,
    ScrollView: View,
    FlatList: View,
  };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("react-native-svg", async () => {
  const { View } = await import("@/test/native-host");
  const part = (p: { children?: ReactNode }) => <View>{p.children}</View>;
  return {
    default: part,
    Defs: part,
    Pattern: part,
    Rect: part,
    Path: part,
    G: part,
    Line: part,
    Circle: part,
    ClipPath: part,
  };
});
vi.mock("@expo/ui/jetpack-compose", () => anyModule());
vi.mock("./system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("expo-router", () => ({
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    navigate: vi.fn(),
    setParams: vi.fn(),
    canGoBack: () => true,
  },
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }),
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({}),
  useNavigation: () => ({ addListener: () => () => {}, setOptions() {} }),
  useIsFocused: () => true,
  usePathname: () => "/",
}));
vi.mock("@react-navigation/native", () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ addListener: () => () => {}, setOptions() {} }),
}));
// The store can't open: its phase is `failed` and nothing is read.
vi.mock("@/data/local-store", () => ({
  useLocalPhase: () => ({ phase: "failed" }),
  useLocalStore: () => null,
  useBundle: () => null,
  useRelaySync: () => ({
    state: "idle",
    outbox: 0,
    quarantine: 0,
    lastSyncedAt: null,
    error: null,
  }),
  useFirstEnvelope: () => null,
  syncLocalNow: () => Promise.resolve(),
  refreshLocal: () => Promise.resolve(),
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => ({
    getPhase: () => ({ phase: "failed" }),
    getStateVersion: () => 0,
    open: () => Promise.resolve(),
    subscribe: () => () => {},
  }),
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("@/safety", () => ({ CloseBackupOffer: () => null }));
vi.mock("./system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("./system/haptics", () => ({ haptic: () => {} }));
vi.mock("./system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
// The chrome around the content: the content as it is.
vi.mock("./system/Screen", async () => {
  const { View } = await import("@/test/native-host");
  const Pass = ({ children }: { children?: ReactNode }) => (
    <View>{children}</View>
  );
  return {
    Screen: Pass,
    ScreenScrollView: Pass,
    useScreenScrollY: () => ({ value: 0, get: () => 0 }),
  };
});
vi.mock("./system/OverflowMenu", () => ({
  BAR_MENU_ANCHOR: {},
  OverflowMenu: () => null,
}));
vi.mock("./system/Refreshable", () => ({
  Refreshable: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("./theme", async () => {
  const { themeFor } = await import("./theme-map");
  return { useTheme: () => themeFor("light") };
});

const roots: [string, () => Promise<ReactNode>][] = [
  [
    "ActivityScreen",
    async () => {
      const { ActivityScreen } = await import("./activity/ActivityScreen");
      return <ActivityScreen />;
    },
  ],
  [
    "SearchView",
    async () => {
      const { SearchView } = await import("./activity/SearchView");
      const { NO_FILTERS } = await import("./activity/filters");
      const { bootstrapFixture } = await import("@/data/test-fixtures");
      return (
        <SearchView
          data={bootstrapFixture() as LocalData}
          today={"2026-12-10" as IsoDate}
          filters={NO_FILTERS}
          onFilters={() => {}}
          onClose={() => {}}
        />
      );
    },
  ],
  [
    "LineActivityScreen",
    async () => {
      const { LineActivityScreen } = await import(
        "./activity/LineActivityScreen"
      );
      // biome-ignore lint/suspicious/noExplicitAny: only the gate is read
      const Root = LineActivityScreen as (p: any) => ReactNode;
      return <Root lineId="line" month="2026-12" />;
    },
  ],
  [
    "HistoryScreen",
    async () => {
      const { HistoryScreen } = await import("./activity/HistoryScreen");
      // biome-ignore lint/suspicious/noExplicitAny: only the gate is read
      const Root = HistoryScreen as (p: any) => ReactNode;
      return <Root subject={{ kind: "account", id: "account" }} />;
    },
  ],
  [
    "PlanScreen",
    async () => {
      const { PlanScreen } = await import("./plan/PlanScreen");
      return <PlanScreen />;
    },
  ],
  [
    "SubscriptionsScreen",
    async () => {
      const { SubscriptionsScreen } = await import(
        "./subscriptions/SubscriptionsScreen"
      );
      // biome-ignore lint/suspicious/noExplicitAny: only the gate is read
      const Root = SubscriptionsScreen as (p: any) => ReactNode;
      return <Root />;
    },
  ],
  [
    "ComptesList",
    async () => {
      const { ComptesList } = await import("./accounts/ComptesList");
      // biome-ignore lint/suspicious/noExplicitAny: only the gate is read
      const Root = ComptesList as (p: any) => ReactNode;
      return (
        <Root renderPot={() => null} renderPocket={() => null} loading={null} />
      );
    },
  ],
  [
    "ComptesDetail",
    async () => {
      const { ComptesDetail } = await import("./accounts/ComptesDetail");
      // biome-ignore lint/suspicious/noExplicitAny: only the gate is read
      const Root = ComptesDetail as (p: any) => ReactNode;
      return <Root kind="account" id="account" />;
    },
  ],
  [
    "CloseScreen",
    async () => {
      const { CloseScreen } = await import("./close/CloseScreen");
      return <CloseScreen month="2026-11" />;
    },
  ],
  [
    "SetupScreen",
    async () => {
      const { SetupScreen } = await import("./setup/SetupScreen");
      return <SetupScreen param={undefined} />;
    },
  ],
];

describe("the store failed to open", () => {
  it.each(roots)("%s says so, with Réessayer", async (_name, root) => {
    const tree = render(await root());
    expect(tree.text(FAILURE_COPY.sentence)).toBeDefined();
    expect(tree.text(FAILURE_COPY.retry)).toBeDefined();
  });
});
