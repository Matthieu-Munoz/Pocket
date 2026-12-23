// _Changer pour un mois_'s amount (plan.md § Month overrides; audit P15,
// P16, P17): a monthly line's is the month's amount, _Montant_, the usual
// amount its placeholder (pencil, P17); a weekly line's is an extra on top
// of its month base, and the label says so for the month picked (_En plus
// ou en moins en décembre_), signed placeholder _+0_. The result strip sits
// above _Enregistrer_ in pencil; the months are the open ones (P16). The
// fields are recorders: each records its props on a host View.
import { type Line, type MonthKey, NBSP } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { type HostNode, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/FormSheet", () => ({
  FormSheet: ({
    children,
    action,
  }: {
    children: ReactNode;
    action: (close: () => void) => ReactNode;
  }) => (
    <>
      {children}
      {action(() => {})}
    </>
  ),
  SheetButton: () => null,
}));
vi.mock("../pocket/ResultStrip", async () => {
  const { View } = await import("@/test/native-host");
  return {
    ResultStrip: (p: Record<string, unknown>) => <View testID="strip" {...p} />,
  };
});
vi.mock("./pocket-store", async () => {
  const { exampleWorld: W } = await import(
    "@pocket/shared/fixtures/example-world"
  );
  return { usePocketData: () => ({ data: { rules: W.rules, closes: [] } }) };
});
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
/** What Plan plans for the line in the month picked; null: not read. */
const plan = vi.hoisted(() => ({
  of: null as null | { planned: number; carried: number },
  asked: [] as string[],
}));
vi.mock("./use-month-plan", () => ({
  useLineMonthPlan: (lineId: string, month: string) => {
    plan.asked.push(`${lineId} ${month}`);
    return plan.of;
  },
}));
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/FormError", () => ({ FormError: () => null }));
vi.mock("./useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../system/SelectField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    SelectField: (p: Record<string, unknown>) => <View testID="month" {...p} />,
  };
});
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

function sheet(name: string, month: MonthKey = DEC) {
  return render(
    <OverrideSheet
      line={line(name)}
      month={month}
      current={DEC}
      onClose={() => {}}
      onSave={async () => {}}
    />,
  );
}

function part(name: string, testID: string, month: MonthKey = DEC) {
  const found = sheet(name, month).nodes.find((n) => n.props.testID === testID);
  if (!found) throw new Error(`no ${testID}`);
  return found.props as HostNode["props"];
}

const amountField = (name: string, month?: MonthKey) =>
  part(name, "amount", month);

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

  it("a monthly line: the month's amount, the usual one its placeholder (P17)", () => {
    const loyer = amountField("Loyer");
    expect(loyer.label).toBe("Montant");
    expect(loyer.placeholder).toBe("780");
    expect(loyer.supportingText ?? null).toBeNull();
  });

  it("ends with the result strip, pencil, the usual amount while the field is empty (P15)", () => {
    const strip = part("Loyer", "strip");
    expect(strip.kind).toBe("planned");
    expect(strip.sentence).toBe(`Loyer${NBSP}: 780${NBSP}€ en décembre`);
    expect(part("Courses", "strip").sentence).toBe(
      `Courses${NBSP}: 155${NBSP}€ en décembre`,
    );
  });

  it("offers the open months from the current one (P16)", () => {
    const options = part("Loyer", "month").options as { value: string }[];
    expect(options.map((o) => o.value).slice(-12)[0]).toBe("2026-12");
    expect(options.at(-1)?.value).toBe("2027-11");
  });

  it("offers only the months the line plans, and opens on one of them", () => {
    const month = part("Assurance auto", "month");
    const values = (month.options as { value: string }[]).map((o) => o.value);
    expect(values).toEqual(["2027-07"]);
    expect(month.value).toBe("2027-07");
    expect(part("Assurance auto", "strip").sentence).toMatch(
      new RegExp(`^Assurance auto${NBSP}: 350${NBSP}€ en juillet`),
    );
  });
});

describe("the strip against the month's plan (audit question 9)", () => {
  it("compares with what the month plans, carry included, for the month picked", () => {
    plan.of = { planned: 78000, carried: 3000 };
    plan.asked = [];
    expect(part("Loyer", "strip").sentence).toBe(
      `Loyer${NBSP}: 810${NBSP}€ en décembre`,
    );
    expect(plan.asked).toContain(`${line("Loyer").id} 2026-12`);
    plan.of = null;
  });
});
