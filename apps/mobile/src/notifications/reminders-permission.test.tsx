// The row that asks for the notifications leaves with the person's answer
// (`settings.permission.notifications`): it moves while Android's question is
// up, and only fades when the permission changed elsewhere.
import { DEFAULT_REMINDERS } from "@pocket/shared";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const phone = vi.hoisted(() => ({
  answer: () => {},
  own: undefined as boolean | undefined,
  press: () => {},
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("./device", () => ({
  askPermission: () =>
    new Promise<void>((done) => {
      phone.answer = done;
    }),
  permissionStore: { get: () => "undetermined", subscribe: () => () => {} },
}));
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("@/ui/home/store-data", () => ({
  useStoreData: () => ({
    data: { settings: { reminders: DEFAULT_REMINDERS } },
  }),
}));
vi.mock("@/ui/home/writes", () => ({ writes: {} }));
vi.mock("@/ui/plan/useOnline", () => ({}));
vi.mock("@/ui/system/haptics", () => ({ haptic: () => {} }));
vi.mock("@/ui/system/snackbar", () => ({ useSnackbar: () => ({}) }));
vi.mock("@/ui/system/FormSheet", () => ({}));
vi.mock("@/ui/system/SelectField", () => ({}));
vi.mock("@/ui/system/RingPressable", () => ({ RingPressable: () => null }));
vi.mock("@/ui/system/Switch", () => ({ Switch: () => null }));
vi.mock("@/ui/system/Button", () => ({
  Button: (p: { onPress: () => void }) => {
    phone.press = p.onPress;
    return null;
  },
}));
vi.mock("./TimeDialog", () => ({}));
vi.mock("./TimeField", () => ({}));
vi.mock("@/ui/settings/SettingsBlock", () => ({
  SettingsSection: (p: { own?: boolean; children: React.ReactNode }) => {
    phone.own = p.own;
    return p.children;
  },
}));

const { RemindersSection } = await import("./RemindersSection");

it("the row's leaving is the person's while they answer", async () => {
  const root = await mount(<RemindersSection />);
  expect(phone.own).toBeUndefined();
  await live(() => phone.press());
  expect(phone.own).toBe(true);
  await live(() => phone.answer());
  expect(phone.own).toBeUndefined();
  await root.unmount();
});
