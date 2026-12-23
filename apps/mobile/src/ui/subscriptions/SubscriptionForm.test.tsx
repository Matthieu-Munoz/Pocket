// The new subscription sheet's submit rule (AP-02, the Abonnements lock):
// the primary button stays on; pressed with something missing, it saves
// nothing and the field says what is missing (_Il manque le montant_, then
// _Il manque le nom_).
import {
  SUBSCRIPTIONS_COPY as C,
  type IsoDate,
  type Renewals,
  renewals,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const seen = vi.hoisted(() => ({
  keys: { cents: null as number | null, text: "", helper: null },
  save: vi.fn(),
  haptic: vi.fn(),
  amountShown: 0,
  index: null as number | null,
  read: (_value: number | null) => {},
  back: () => {},
  subscriptions: null as Renewals | null,
  presses: new Map<string, () => void>(),
  choose: (_value: string) => {},
  button: {} as Record<string, unknown>,
  amount: {} as Record<string, unknown>,
  name: {} as Record<string, unknown>,
}));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    BackHandler: { addEventListener: () => ({ remove() {} }) },
  })),
);
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/haptics", () => ({ haptic: seen.haptic }));
vi.mock("expo-router", () => ({ router: {}, useFocusEffect: () => {} }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../ahead/Forecast", () => ({
  ForecastBar: ({
    name,
    open,
    onPress,
    children,
  }: {
    name: string;
    open: boolean;
    onPress: () => void;
    children: ReactNode;
  }) => {
    seen.presses.set(name, onPress);
    return open ? children : null;
  },
  ForecastPocket: ({
    chart,
    index,
    read,
  }: {
    chart: { amount: number };
    index: number | null;
    read: (value: number | null) => void;
  }) => {
    seen.amountShown = chart.amount;
    seen.index = index;
    seen.read = read;
    return null;
  },
  style: () => ({}),
  useFutureSave: () => ({ save: seen.save, busy: false, error: "" }),
}));
vi.mock("../bars/chrome", () => ({ useHideBottomChrome: () => {} }));
vi.mock("../home/store-data", () => ({
  useTodayStore: () => ({ data: seen.subscriptions }),
}));
vi.mock("../objects/AmountEntry", () => ({
  AmountEntry: (p: Record<string, unknown>) => {
    seen.amount = p;
    return null;
  },
}));
vi.mock("../objects/ChoiceStrip", () => ({
  ChoiceStrip: ({ onChange }: { onChange: (value: string) => void }) => {
    seen.choose = onChange;
    return null;
  },
}));
vi.mock("../objects/SheetKeypad", () => ({
  SheetKeypad: () => null,
  useKeypadAmount: () => ({ ...seen.keys, press: () => {} }),
}));
vi.mock("../plan/PlanEditorParts", () => ({ DayPicker: () => null }));
vi.mock("../pocket/MoneyInText", () => ({ MoneyInText: () => null }));
vi.mock("../system/Button", () => ({
  Button: (p: Record<string, unknown>) => {
    seen.presses.set(p.label as string, p.onPress as () => void);
    seen.button = p;
    return null;
  },
}));
vi.mock("../system/FormSheet", () => ({
  FormSheet: (p: {
    children: ReactNode;
    action: (done: () => void) => ReactNode;
  }) => (
    <>
      {p.children}
      {p.action(() => {})}
    </>
  ),
}));
vi.mock("../system/TextField", () => ({
  TextField: (p: Record<string, unknown>) => {
    seen.name = p;
    return null;
  },
}));
vi.mock("../system/SelectField", () => ({ SelectField: () => null }));
vi.mock("../system/Screen", () => ({
  Screen: ({
    children,
    onBack,
  }: {
    children: ReactNode;
    onBack: () => void;
  }) => {
    seen.back = onBack;
    return children;
  },
  ScreenScrollView: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/StoreGate", () => ({ StoreGate: () => null }));
vi.mock("../system/BottomBar", () => ({
  BottomBar: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("./SubscriptionsEmpty", () => ({ SubscriptionsEmpty: () => null }));

const { SubscriptionForm, SubscriptionsScreen } = await import(
  "./SubscriptionsScreen"
);

const view = {
  rows: [],
  bills: [],
  today: "2026-12-10",
} as unknown as Renewals;

const press = () => live(() => (seen.button.onPress as () => void)());

beforeEach(() => {
  seen.keys = { cents: null, text: "", helper: null };
  seen.save.mockClear();
  seen.presses.clear();
});

it("stays enabled and says the amount is missing first", async () => {
  const root = await mount(
    <SubscriptionForm view={view} target="new" close={() => {}} />,
  );
  expect(seen.button.disabled).toBeFalsy();
  expect(seen.amount.supportingText).toBeNull();
  await press();
  expect(seen.save).not.toHaveBeenCalled();
  expect(seen.amount.supportingText).toBe(C.missingAmount);
  expect(seen.name.errorText).toBeUndefined();
  await root.unmount();
});

it("then says the name is missing, and saves once both are there", async () => {
  seen.keys = { cents: 999, text: "9,99", helper: null };
  const root = await mount(
    <SubscriptionForm view={view} target="new" close={() => {}} />,
  );
  await press();
  expect(seen.save).not.toHaveBeenCalled();
  expect(seen.button.disabled).toBeFalsy();
  expect(seen.name.errorText).toBe(C.missingName);
  await live(() => (seen.name.onChangeText as (t: string) => void)("Musique"));
  expect(seen.name.errorText).toBeUndefined();
  await press();
  expect(seen.save).toHaveBeenCalledWith(
    expect.objectContaining({ kind: "new", name: "Musique", amount: 999 }),
    expect.any(Function),
  );
  await root.unmount();
});

it("submits the chosen payments even if sync moves one before a group stop", async () => {
  const today = "2026-12-10" as IsoDate;
  const store = new TestStore(exampleWorld, today);
  const id = exampleIds.lines.netflix;
  seen.subscriptions = renewals(store.state, today);
  const root = await mount(<SubscriptionsScreen />);
  const tap = (name: string) =>
    live(() => {
      const action = seen.presses.get(name);
      if (!action) throw Error(name);
      action();
    });
  for (const name of ["Netflix", "Téléphone"]) {
    await tap(name);
    await tap(C.trySkip);
  }
  await live(() => seen.choose("after"));
  store.ok({
    type: "lineOverride.put",
    lineId: id,
    month: "2026-12",
    body: { amount: 0 },
  });
  seen.subscriptions = renewals(store.state, today);
  await root.rerender(<SubscriptionsScreen />);
  expect(
    seen.subscriptions?.rows.find((r) => r.line.id === id)?.next?.date,
  ).toBe("2027-01-15");
  await tap("Arrêter ces 2");
  expect(seen.save).toHaveBeenCalledOnce();
  const action = seen.save.mock.calls[0]?.[0];
  expect(action).toMatchObject({
    kind: "stop",
    after: true,
    items: expect.arrayContaining([
      { id, next: { month: "2026-12", date: "2026-12-15", amount: 1349 } },
    ]),
  });
  expect(store.run({ type: "future.save", action })).toHaveProperty("error");
  // A deliberate new timing choice takes the revised payment dates.
  await live(() => seen.choose("now"));
  await live(() => seen.choose("after"));
  await tap("Arrêter ces 2");
  const revised = seen.save.mock.calls[1]?.[0];
  store.ok({ type: "future.save", action: revised });
  expect(store.get("line", id)?.endMonth).toBe("2027-01");
  expect(store.get("line", exampleIds.lines.telephone)?.endMonth).toBe(
    "2026-12",
  );
  await root.unmount();
});

it("Back leaves the month before discarding the subscription trial", async () => {
  const today = "2026-12-10" as IsoDate;
  const store = new TestStore(exampleWorld, today);
  seen.subscriptions = renewals(store.state, today);
  const root = await mount(<SubscriptionsScreen />);
  try {
    expect(seen.amountShown).toBe(3198);
    await live(() => seen.presses.get("Netflix")?.());
    await live(() => seen.presses.get(C.trySkip)?.());
    await live(() => seen.choose("after"));
    expect(seen.amountShown).toBe(1849);
    await live(() => seen.read(11));
    expect(seen.index).toBe(11);
    await live(() => seen.back());
    expect(seen.index).toBeNull();
    expect(seen.amountShown).toBe(1849);
    await live(() => seen.back());
    expect(seen.amountShown).toBe(3198);
    expect(seen.save).not.toHaveBeenCalled();
  } finally {
    await root.unmount();
  }
});
