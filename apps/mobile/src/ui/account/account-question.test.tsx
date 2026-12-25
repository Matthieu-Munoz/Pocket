// _Se déconnecter_ may end a change of key first: the store closes and opens
// again, Réglages' sections leave and come back, and the question is there.
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const world = vi.hoisted(() => ({
  plan: (_: unknown) => {},
  press: () => {},
  loading: false,
  render: () => {},
  asked: 0,
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("expo-router", () => ({ router: { replace() {}, push() {} } }));
vi.mock("expo-image", () => ({ Image: () => null }));
vi.mock("@/data/auth", () => ({
  auth: { check: async () => {} },
  localDataPort: () => ({}),
  planSignOut: () =>
    new Promise((resolve) => {
      world.plan = resolve;
    }),
  sameStakes: () => true,
  SignOutNeedsConfirmation: class extends Error {},
  useSession: () => ({
    status: "signedIn",
    user: { name: "Camille", email: "camille@example.test", pictureUrl: null },
  }),
}));
vi.mock("../plan/useOnline", () => ({ useOnline: () => true }));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/Arrive", () => ({
  Arrive: (p: { children: React.ReactNode }) => p.children,
}));
vi.mock("../settings/SettingsBlock", () => ({
  SettingsSection: (p: { children: React.ReactNode }) => p.children,
  SettingsRow: (p: { testID: string; onPress(): void }) => {
    if (p.testID === "account-sign-out") world.press = p.onPress;
    return null;
  },
}));
vi.mock("./AccountDialogs", () => ({
  DeleteAccountDialog: () => null,
  KeepDataDialog: () => null,
  SignOutDialog: () => {
    world.asked++;
    return null;
  },
}));

const { useReducer } = await import("react");
const { AccountSection, useAccountQuestion } = await import("./AccountSection");

function Settings() {
  const question = useAccountQuestion();
  const [, again] = useReducer((n: number) => n + 1, 0);
  world.render = again;
  return world.loading ? null : <AccountSection question={question} />;
}

it("asks once the sections are back, without another press", async () => {
  const root = await mount(<Settings />);
  await live(() => world.press());
  world.loading = true;
  await live(() => world.render());
  await live(() => world.plan({ kind: "cloud", unsent: 0, canExport: true }));
  expect(world.asked).toBe(0);
  world.loading = false;
  await live(() => world.render());
  expect(world.asked).toBeGreaterThan(0);
  await root.unmount();
});
