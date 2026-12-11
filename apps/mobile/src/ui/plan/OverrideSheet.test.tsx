// _Changer pour un mois_'s amount (plan.md § Month overrides; audit P15): a
// monthly line's is the month's amount, _Montant_, the usual amount under
// it; a weekly line's is an extra on top of its month base, and the label
// says so for the month picked (_En plus ou en moins en décembre_), signed
// placeholder _+0_. The fields are recorders: each records its props on a
// host View.
import type { Line, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { type HostNode, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("./FormSheet", () => ({
  FormSheet: ({ children }: { children: ReactNode }) => children,
  SheetButton: () => null,
}));
vi.mock("./FormError", () => ({ FormError: () => null }));
vi.mock("./useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../system/SelectField", () => ({ SelectField: () => null }));
vi.mock("../system/AmountField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    AmountField: (p: Record<string, unknown>) => (
      <View testID="amount" {...p} />
    ),
  };
});

const { OverrideSheet } = await import("./OverrideSheet");

const DEC = "2026-12" as MonthKey;
const line = (name: string) =>
  exampleWorld.lines.find((l) => l.name === name) as Line;

function amountField(name: string, month: MonthKey = DEC): HostNode["props"] {
  const tree = render(
    <OverrideSheet
      line={line(name)}
      month={month}
      current={DEC}
      onClose={() => {}}
      onSave={async () => {}}
    />,
  );
  const field = tree.nodes.find((n) => n.props.testID === "amount");
  if (!field) throw new Error("no amount field");
  return field.props;
}

describe("the override sheet's amount (audit P15)", () => {
  it("a weekly line: an extra for that month, signed", () => {
    const courses = amountField("Courses");
    expect(courses.label).toBe("En plus ou en moins en décembre");
    expect(courses.placeholder).toBe("+0");
    expect(courses.allowNegative).toBe(true);
    expect(courses.supportingText ?? null).toBeNull();
    expect(amountField("Courses", "2027-01" as MonthKey).label).toBe(
      "En plus ou en moins en janvier 2027",
    );
  });

  it("a monthly line: the month's amount, the usual one under it", () => {
    const loyer = amountField("Loyer");
    expect(loyer.label).toBe("Montant");
    expect(loyer.placeholder ?? null).toBeNull();
    expect(String(loyer.supportingText)).toMatch(/^780/);
  });
});
