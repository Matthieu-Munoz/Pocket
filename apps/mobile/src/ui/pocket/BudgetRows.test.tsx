// The upcoming row's _Valider_, and the _Hors plan_ row (pocket-components
// § Line row, Unplanned variant):
// the same dashed avatar Activity draws for an operation with no line, with
// `more_horiz` (the row totals many operations, so no one's emoji), one
// focus stop speaking its sentence.
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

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
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: ({ label, ...props }: { label: string }) => (
      <Pressable {...props}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("./LineBar", () => ({ LineBar: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { UpcomingRow } = await import("./BudgetRows");

const upcoming = {
  line: { id: "l", name: "Électricité" },
  group: null,
  potNote: null,
  spoken: "Électricité, 68 euros prévus, à valider aujourd’hui.",
  item: { lineId: "l", month: "2026-12" },
  view: {
    name: "Électricité",
    ring: "dashed",
    metaStart: "À valider",
    metaEnd: ", aujourd’hui",
    icon: "schedule",
    amount: "68 €",
    validate: true,
    validateLabel: "Valider",
    validateSpoken: "Valider Électricité",
  },
} as unknown as Parameters<typeof UpcomingRow>[0]["row"];

afterEach(() => {
  device.fontScale = 1;
});

describe("UpcomingRow's _Valider_ (audit M2)", () => {
  const row = () =>
    render(
      (
        <UpcomingRow
          row={upcoming}
          onPress={() => {}}
          onLongPress={() => {}}
          onValidate={() => {}}
        />
      ) as ReactNode,
    );
  const slot = (tree: ReturnType<typeof render>) => {
    const node = tree.nodes.find((n) => n.props.testID === "upcoming-validate");
    if (!node) throw new Error("no _Valider_");
    return node;
  };

  it("ends the meta line: the row keeps the others' height", () => {
    const tree = row();
    const pressable = tree.nodes.find(
      (n) => n.props.accessibilityLabel === upcoming.spoken,
    );
    expect(pressable?.style.minHeight).toBe(72);
    const line = tree.parentOf(slot(tree));
    expect(line.style.flexDirection).toBe("row");
    expect(
      tree.commonParent(tree.text("À valider"), tree.text("Valider")).id,
    ).toBe(line.id);
    // 48dp less what reaches over the lines around: the 20dp meta line's.
    const { marginTop, marginBottom } = slot(tree).style as {
      marginTop: number;
      marginBottom: number;
    };
    expect(48 + marginTop + marginBottom).toBeLessThanOrEqual(22);
    // Inside the row (its 12dp padding): Android loses a touch outside it.
    expect(-marginBottom).toBeLessThanOrEqual(12);
  });

  it("from 130 % text it takes its own line", () => {
    device.fontScale = 2;
    const tree = row();
    expect(slot(tree).style.marginTop).toBeUndefined();
    expect(tree.parentOf(slot(tree)).style.flexDirection).toBeUndefined();
  });
});
