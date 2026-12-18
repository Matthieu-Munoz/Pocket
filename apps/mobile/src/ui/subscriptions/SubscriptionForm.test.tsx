// The new subscription sheet's submit rule (AP-02, the Abonnements lock):
// the primary button stays on; pressed with something missing, it saves
// nothing and the field says what is missing (_Il manque le montant_, then
// _Il manque le nom_).
import { SUBSCRIPTIONS_COPY as C, type Renewals } from "@pocket/shared";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const seen = vi.hoisted(() => ({
  keys: { cents: null as number | null, text: "", helper: null },
  save: vi.fn(),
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
vi.mock("expo-router", () => ({ router: {}, useFocusEffect: () => {} }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../ahead/Forecast", () => ({
  ForecastBar: () => null,
  ForecastPocket: () => null,
  style: () => ({}),
  useFutureSave: () => ({ save: seen.save, busy: false, error: null }),
}));
vi.mock("../bars/chrome", () => ({ useHideBottomChrome: () => {} }));
vi.mock("../home/store-data", () => ({ useTodayStore: () => ({}) }));
vi.mock("../objects/AmountEntry", () => ({
  AmountEntry: (p: Record<string, unknown>) => {
    seen.amount = p;
    return null;
  },
}));
vi.mock("../objects/ChoiceStrip", () => ({ ChoiceStrip: () => null }));
vi.mock("../objects/SheetKeypad", () => ({
  SheetKeypad: () => null,
  useKeypadAmount: () => ({ ...seen.keys, press: () => {} }),
}));
vi.mock("../plan/PlanEditorParts", () => ({ DayPicker: () => null }));
vi.mock("../pocket/MoneyInText", () => ({ MoneyInText: () => null }));
vi.mock("../system/Button", () => ({
  Button: (p: Record<string, unknown>) => {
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
  Screen: () => null,
  ScreenScrollView: () => null,
}));
vi.mock("../system/StoreGate", () => ({ StoreGate: () => null }));
vi.mock("../system/BottomBar", () => ({ BottomBar: () => null }));
vi.mock("./SubscriptionsEmpty", () => ({ SubscriptionsEmpty: () => null }));

const { SubscriptionForm } = await import("./SubscriptionsScreen");

const view = {
  rows: [],
  bills: [],
  today: "2026-12-10",
} as unknown as Renewals;

const press = () => live(() => (seen.button.onPress as () => void)());

beforeEach(() => {
  seen.keys = { cents: null, text: "", helper: null };
  seen.save.mockClear();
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
