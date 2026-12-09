// Add's sheets take the sheet's full width (system-components § Bottom
// sheets): the React Native content is hosted with its height from the
// content and its width from the sheet. Matching both axes sized the sheet's
// content to its own widest child, so _Plus d’options_ showed narrower than
// the screen with a wider margin on the end side.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View } = await import("@/test/native-host");
  const Pass = ({ children }: { children?: ReactNode }) => (
    <View>{children}</View>
  );
  return {
    AlertDialog: Pass,
    Text: Pass,
    ModalBottomSheet: Pass,
    TextButton: Pass,
    RNHostView: ({
      matchContents,
      children,
    }: {
      matchContents?: unknown;
      children: ReactNode;
    }) => (
      <View testID="rn-host" matchContents={matchContents}>
        {children}
      </View>
    ),
  };
});
vi.mock("../system/PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
const nothing = () => null;
vi.mock("../plan/GroupAvatar", () => ({ GroupAvatar: nothing }));
vi.mock("../pocket/MoneyText", () => ({ MoneyText: nothing }));
vi.mock("../system/Button", () => ({ Button: nothing }));
vi.mock("../system/Chip", () => ({ Chip: nothing }));
vi.mock("../system/DateField", () => ({ DateField: nothing }));
vi.mock("../system/Icon", () => ({ Icon: nothing }));
vi.mock("../system/SearchField", () => ({ SearchField: nothing }));
vi.mock("../system/SelectField", () => ({ SelectField: nothing }));
vi.mock("../system/Switch", () => ({ Switch: nothing }));
vi.mock("../system/TextField", () => ({ TextField: nothing }));
vi.mock("./PotAvatar", () => ({ PotAvatar: nothing }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AddSheet } = await import("./sheets");

describe("Add's sheets", () => {
  it("host their content at the sheet's width, their height from it", () => {
    const tree = render(
      <AddSheet title="Plus d’options" onClose={() => {}}>
        {() => null}
      </AddSheet>,
    );
    const host = tree.nodes.find((n) => n.props.testID === "rn-host");
    expect(host?.props.matchContents).toEqual({ vertical: true });
  });
});
