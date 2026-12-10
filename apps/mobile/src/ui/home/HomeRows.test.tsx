// Home's _Hors plan_ row (pocket-components § Line row, Unplanned variant):
// the same dashed avatar Activity draws for an operation with no line, with
// `more_horiz` (the row totals many operations, so no one's emoji), one
// focus stop speaking its sentence.
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-svg", () => {
  const Nothing = () => null;
  return { default: Nothing, Circle: Nothing };
});
vi.mock("../activity/ActivityAvatar", async () => {
  const { View } = await import("@/test/native-host");
  return {
    ActivityAvatar: ({ avatar }: { avatar: unknown }) => (
      <View testID="avatar" avatar={avatar} />
    ),
  };
});
vi.mock("../plan/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("./LineBar", () => ({ LineBar: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { UnplannedRow } = await import("./HomeRows");

describe("UnplannedRow", () => {
  it("draws Activity's dashed avatar, the label, the total and the count", () => {
    const tree = render(
      <UnplannedRow
        view={{
          label: "Hors plan",
          amount: "42,50 €",
          meta: "3 dépenses",
          spoken: "Hors plan, 42 euros 50, 3 dépenses.",
          visible: true,
        }}
        onPress={() => {}}
      />,
    );
    const avatar = tree.nodes.find((n) => n.props.testID === "avatar");
    expect(avatar?.props.avatar).toEqual({ kind: "unplanned", emoji: null });
    expect(tree.text("Hors plan")).toBeDefined();
    expect(tree.text("42,50 €")).toBeDefined();
    expect(tree.text("3 dépenses")).toBeDefined();
    const row = tree.nodes.find((n) => n.props.accessibilityRole === "button");
    expect(row?.props.accessibilityLabel).toBe(
      "Hors plan, 42 euros 50, 3 dépenses.",
    );
  });
});
