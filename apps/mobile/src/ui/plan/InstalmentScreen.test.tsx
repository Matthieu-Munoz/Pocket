import {
  type Cents,
  type IsoDate,
  type MonthKey,
  monthInputFor,
  plannedAmount,
  planPocket,
} from "@pocket/shared";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { emptyStore, type WorldStore, worldStore } from "../home/test-store";
import { createLocalApi } from "./local-api";
import { offersSetAside } from "./set-aside-form";

const at = vi.hoisted(() => ({
  world: null as WorldStore | null,
  back: vi.fn(),
  changeName: vi.fn(),
  changeAmount: vi.fn(),
  said: [] as { message: string; action?: { onPress: () => void } }[],
  tray: {} as { month: MonthKey; margin: number; onSave: () => void },
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({
  router: { back: at.back, canGoBack: () => true, push: () => {} },
  useIsFocused: () => true,
  usePreventRemove: () => () => {},
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => at.world?.controller,
}));
vi.mock("@/data/today", async (real) => ({
  ...(await real<typeof import("@/data/today")>()),
  deviceToday: () => "2028-02-11",
}));
vi.mock("../shared-month", () => ({ useSharedMonth: () => ["2028-01"] }));
const pass = ({ children }: { children: ReactNode }) => children;
const nothing = () => null;
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/AmountField", () => ({ AmountField: nothing }));
vi.mock("../system/Button", () => ({ Button: nothing }));
vi.mock("../system/BottomBar", () => ({ BottomBar: pass }));
vi.mock("../system/FormError", () => ({ FormError: nothing }));
vi.mock("../system/ConfirmDialog", () => ({ DiscardDialog: nothing }));
vi.mock("../system/Screen", () => ({ Screen: pass, ScreenScrollView: pass }));
vi.mock("../system/FieldFrame", () => ({ InlineFields: pass }));
vi.mock("../system/SelectField", () => ({ SelectField: nothing }));
vi.mock("../system/SegmentedButtons", () => ({ SegmentedButtons: nothing }));
vi.mock("../system/haptics", () => ({ haptic: nothing }));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({
    show: (s: (typeof at.said)[number]) => at.said.push(s),
  }),
}));
vi.mock("../system/TextField", () => ({
  TextField: (p: { onChangeText: typeof at.changeName }) => {
    at.changeName = p.onChangeText;
    return null;
  },
}));
vi.mock("./FieldAnchor", () => ({
  FieldAnchor: pass,
  FieldAnchors: pass,
  useFieldAnchors: () => ({}),
}));
vi.mock("./PlanEditorParts", () => ({
  DayPicker: nothing,
  MoreOptions: nothing,
  Meaning: nothing,
  EditorAmount: (p: { onChange: typeof at.changeAmount }) => {
    at.changeAmount = p.onChange;
    return null;
  },
  EditorTray: (p: typeof at.tray) => {
    at.tray = p;
    return null;
  },
}));
vi.mock("./useOnline", () => ({ writeErrorMessage: String }));
const { InstalmentScreen } = await import("./InstalmentScreen");
const { SetAsideScreen } = await import("./SetAsideScreen");

it.each(["closed", "open", "reopened"])(
  "shows the saved January margin for a €100 payment (%s)",
  async (state) => {
    at.back.mockClear();
    const world = await emptyStore("2028-01-05" as IsoDate);
    at.world = world;
    const { store } = world;
    const api = createLocalApi(() => store);
    const jan = "2028-01" as MonthKey;
    const feb = "2028-02" as MonthKey;
    await api.settingsStartDay({ body: { startDay: 5 } });
    await api.accountsCreate({
      body: {
        name: "Courant",
        kind: "current",
        startingBalance: 100000 as Cents,
        startingDate: "2028-01-05" as IsoDate,
      },
    });
    await api.groupsCreate({
      body: { name: "Prêts", icon: "subscriptions", color: "menthe" },
    });
    await api.setupPatch({ body: { done: true } });
    world.setToday("2028-02-11" as IsoDate);
    if (state !== "open")
      expect(
        await store.run({
          type: "month.close",
          month: jan,
          body: { leftoverChoice: null },
        }),
      ).not.toHaveProperty("error");
    if (state === "reopened")
      expect(
        await store.run({ type: "month.reopen", month: jan }),
      ).not.toHaveProperty("error");
    const root = await mount(<InstalmentScreen />);
    try {
      await live(() => at.changeName("Vélo"));
      await live(() => at.changeAmount(30000, null));
      const preview = at.tray;
      expect(preview.month).toBe(jan);
      await live(() => preview.onSave());
      await live(() =>
        vi.waitFor(() => expect(at.back).toHaveBeenCalledOnce()),
      );
      const line = store.state.all("line").find((l) => l.name === "Vélo");
      if (!line) throw new Error("Missing purchase");
      const input = monthInputFor(store.state, jan);
      expect(plannedAmount(line, jan, input)).toBe(10000);
      expect(planPocket(monthInputFor(store.state, feb)).margin).toBe(-10000);
      const saved = planPocket(input).margin;
      expect(saved).toBe(state === "closed" ? 0 : -10000);
      expect(preview.margin).toBe(saved);
    } finally {
      await root.unmount();
    }
  },
);

// _Annuler_ after either form takes back all it made (PL-72).
const undone = async () => {
  await live(() => vi.waitFor(() => expect(at.said).toHaveLength(1)));
  await live(() => at.said[0]?.action?.onPress());
};
it("a purchase just made can be taken back", async () => {
  const world = await worldStore("2028-02-11" as IsoDate);
  at.world = world;
  at.said = [];
  const root = await mount(<InstalmentScreen />);
  await live(() => at.changeName("Vélo"));
  await live(() => at.changeAmount(30000, null));
  await live(() => at.tray.onSave());
  const made = () =>
    world.store.state.all("line").some((l) => l.name === "Vélo");
  await live(() => vi.waitFor(() => expect(made()).toBe(true)));
  await undone();
  expect(at.said[0]?.message).toMatch(/^Ajouté au plan/);
  await live(() => vi.waitFor(() => expect(made()).toBe(false)));
  await root.unmount();
});

it("a provision made from a bill goes whole: its lines, its pot, and the bill is back", async () => {
  const world = await worldStore("2028-02-11" as IsoDate);
  at.world = world;
  at.said = [];
  const bill = world.store.state
    .all("line")
    .find((l) => offersSetAside(l, "2028-02" as MonthKey));
  if (!bill) throw new Error("Missing a bill to prepare");
  const now = () => ({
    lines: world.store.state
      .all("line")
      .map((l) => [l.id, !!l.archivedAt])
      .sort(),
    pots: world.store.state
      .all("pot")
      .map((p) => p.id)
      .sort(),
  });
  const before = now();
  const root = await mount(<SetAsideScreen billId={bill.id} />);
  await live(() => at.tray.onSave());
  await live(() => vi.waitFor(() => expect(at.said).toHaveLength(1)));
  expect(at.said[0]?.message).toBe("Plan modifié");
  expect(now()).not.toEqual(before);
  await undone();
  await live(() => vi.waitFor(() => expect(now()).toEqual(before)));
  await root.unmount();
});
