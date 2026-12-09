// Add's sheets take the sheet's full width (system-components § Bottom
// sheets): the React Native content is hosted with its height from the
// content and its width from the sheet. Matching both axes sized the sheet's
// content to its own widest child, so _Plus d’options_ showed narrower than
// the screen with a wider margin on the end side.
import type { MonthKey } from "@pocket/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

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
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: ({ label }: { label: string }) => (
      <Pressable>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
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

const { AddSheet, OptionsSheet } = await import("./sheets");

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

// At 200 % the options outgrow the screen (wrapped switch labels, a
// two-line select): the fields scroll inside the sheet and _Terminé_ stays
// under them, never pushed under the navigation bar.
describe("Plus d’options", () => {
  it("scrolls its fields, Terminé below them", () => {
    device.fontScale = 2;
    const tree = render(
      <OptionsSheet
        description=""
        onDescription={() => {}}
        tags={[]}
        onTags={() => {}}
        recentTags={[]}
        refund={false}
        onRefund={() => {}}
        pot={null}
        countsFor={"2026-12" as MonthKey}
        countsForChoices={["2026-11" as MonthKey, "2026-12" as MonthKey]}
        onCountsFor={() => {}}
        focus={null}
        onClose={() => {}}
      />,
    );
    const scroll = tree.nodes.find((n) => n.props.testID === "options-fields");
    if (!scroll) throw new Error("no scrolling fields");
    expect(scroll.style.maxHeight).toBeGreaterThan(0);
    expect(scroll.style.maxHeight).toBeLessThan(device.height);
    // _Terminé_ is outside the scroll.
    const done = tree.text("Terminé");
    let at = tree.parentOf(done);
    while (at.parent !== null) {
      expect(at.id).not.toBe(scroll.id);
      at = tree.parentOf(at);
    }
  });
});
