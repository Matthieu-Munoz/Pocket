// A label and its amount (Corriger le solde's _Solde dans Pocket_, the
// check-in's _Reste à dépenser en décembre_) at large text (G-9): at 200 %
// _−58 508,17 €_ ran off the sheet. From 130 % the amount goes under its
// label (10-accessibility § Text size and zoom).
import type { Cents } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("./MoneyText", async () => {
  const { Text } = await import("@/test/native-host");
  return { MoneyText: () => <Text>amount</Text> };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { LabelAmountRow } = await import("./LabelAmountRow");

const row = (fontScale: number) => {
  device.fontScale = fontScale;
  const tree = render(
    <LabelAmountRow
      label="Solde dans Pocket"
      cents={-5850817 as Cents}
      spoken="Solde dans Pocket, moins 58508 euros 17"
    />,
  );
  const label = tree.text("Solde dans Pocket");
  return { label, row: tree.commonParent(label, tree.text("amount")) };
};

describe("a label and its amount", () => {
  it("side by side at 100 %, the label taking the room left", () => {
    const at = row(1);
    expect(at.row.style).toMatchObject({
      flexDirection: "row",
      alignItems: "center",
    });
    expect(at.label.style.flex).toBe(1);
  });

  it("the amount under the label from 130 %", () => {
    const at = row(1.3);
    expect(at.row.style).toMatchObject({
      flexDirection: "column",
      alignItems: "flex-start",
    });
    expect(at.label.style.flex).toBeUndefined();
  });

  it("is one focus stop with its spoken label", () => {
    expect(row(1).row.props).toMatchObject({
      accessible: true,
      accessibilityLabel: "Solde dans Pocket, moins 58508 euros 17",
    });
  });
});
