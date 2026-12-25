// Réglages › _Compte Google_: the account's picture sits in the rows' 24 dp
// leading slot, centred on their icons, so its name and address start on
// the block's text column (AM18).
import { size, space } from "@pocket/tokens";
import { expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("expo-router", () => ({ router: { replace: vi.fn() } }));
vi.mock("expo-image", async () => ({
  Image: (await import("@/test/native-host")).View,
}));
vi.mock("@/data/auth", () => ({
  auth: { check: async () => {} },
  localDataPort: () => ({}),
  planSignOut: async () => null,
  sameStakes: () => true,
  SignOutNeedsConfirmation: class extends Error {},
  useSession: () => ({
    status: "signedIn",
    user: {
      name: "Camille",
      email: "camille@example.test",
      pictureUrl: "https://example.test/c.png",
    },
  }),
}));
vi.mock("../plan/useOnline", () => ({ useOnline: () => true }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/PocketHost", () => ({ PocketHost: () => null }));
vi.mock("@expo/ui/jetpack-compose", () => ({ LoadingIndicator: () => null }));
vi.mock("@expo/ui/jetpack-compose/modifiers", () => ({ size: () => null }));
vi.mock("./AccountDialogs", () => ({
  DeleteAccountDialog: () => null,
  KeepDataDialog: () => null,
  SignOutDialog: () => null,
}));

const { AccountSection, useAccountQuestion } = await import("./AccountSection");

const Section = () => <AccountSection question={useAccountQuestion()} />;

it("starts the name and address on the block's text column (AM18)", () => {
  const tree = render(<Section />);
  const identity = tree.nodes.find(
    (n) => n.props.accessibilityLabel === "Camille, camille@example.test",
  );
  if (!identity) throw Error("no identity row");
  const picture = tree.nodes.find(
    (n) => n.parent === identity.id && n.style.width === size.avatar,
  );
  expect(picture?.style.height).toBe(size.avatar);
  const start =
    Number(identity.style.paddingLeft ?? identity.style.paddingHorizontal) +
    size.avatar +
    Number(identity.style.columnGap ?? identity.style.gap);
  // A settings row's text: its padding, the 24 dp icon, the gap.
  expect(start).toBe(space[4] + size.icon + space[4]);
});
