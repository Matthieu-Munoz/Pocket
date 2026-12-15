// Step 6's _Revenus et dépenses à date fixe_ rows (audit S2, 2026-12-11): each row shows
// the line's name, its amount beside it, and TalkBack reads the name with
// the planned amount (_Salaire, 2400 euros prévus_, setup.md §
// Accessibility). The spoken label once showed as the row's text, so every
// amount appeared twice. On the example world, today 10 December 2026.
import type { IsoDate, PlanContext } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: { View, Text, createAnimatedComponent: () => () => null },
    ReduceMotion: { Never: "never" },
    interpolateColor: () => "",
    useAnimatedProps: () => ({}),
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("react-native-svg", () => ({ default: () => null, Path: () => null }));
vi.mock("../../plan/pocket-store", () => ({ localApi: {} }));
vi.mock("../../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});
// What the rows sit in, and what they hold beside the checkbox, as stubs.
vi.mock("../../pocket/MoneyText", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    MoneyText: ({
      cents,
      importantForAccessibility,
    }: {
      cents: number;
      importantForAccessibility?: string;
    }) => (
      <Text
        testID="money"
        importantForAccessibility={importantForAccessibility}
      >{`money:${cents}`}</Text>
    ),
  };
});
vi.mock("../../system/AmountField", () => ({ AmountField: () => null }));
vi.mock("../../system/Button", () => ({ Button: () => null }));
vi.mock("../../system/IconButton", () => ({ IconButton: () => null }));

const excluded = new Set<string>(exampleWorld.baselineExcludes);
const ctx: PlanContext = {
  rules: exampleWorld.rules,
  groups: exampleWorld.groups,
  lines: exampleWorld.lines.filter((l) => !excluded.has(l.id)),
  overrides: [],
  transactions: [],
  carried: [],
  pendingTransfers: [],
  pots: exampleWorld.pots.map((p) => ({ ...p, balance: 0, owedBack: 0 })),
  accounts: exampleWorld.accounts,
  closes: [],
};
const today = "2026-12-10" as IsoDate;

vi.mock("../frame", () => ({
  useSetup: () => ({ ctx, today }),
  useSetupNav: () => ({ busy: null, advance: () => {}, errorBox: null }),
  StepLayout: ({
    children,
    bottom,
  }: {
    children: ReactNode;
    bottom: ReactNode;
  }) => (
    <>
      {children}
      {bottom}
    </>
  ),
  StepButtons: () => null,
}));
vi.mock("../../pocket/ResultStrip", async () => {
  const { View } = await import("@/test/native-host");
  return {
    ResultStrip: (p: Record<string, unknown>) => <View testID="strip" {...p} />,
  };
});

const { AlreadyStep } = await import("./AlreadyStep");

describe("Step 6's check rows (audit S2)", () => {
  it("show the line's name, and TalkBack reads it with the planned amount", () => {
    const tree = render(<AlreadyStep />);
    const salaire = tree.nodes.find(
      (n) =>
        n.props.accessibilityRole === "checkbox" &&
        n.props.accessibilityLabel === "Salaire, 2400 euros prévus",
    );
    if (!salaire) throw new Error("no Salaire checkbox");
    const inside = (id: number | null): boolean =>
      id !== null &&
      (id === salaire.id ||
        inside(tree.nodes.find((x) => x.id === id)?.parent ?? null));
    const words = tree.nodes
      .filter((n) => n.type === "Text" && inside(n.parent))
      .map((n) => n.text);
    expect(words).toEqual(["Salaire"]);
    // No row prints a spoken label.
    expect(
      tree.nodes.filter(
        (n) => n.type === "Text" && /euros? prévus?/.test(n.text),
      ),
    ).toEqual([]);
  });
});

describe("Step 6's row amount under TalkBack (MP-A3)", () => {
  it("is not a stop of its own: the checkbox already says it", () => {
    const tree = render(<AlreadyStep />);
    const figures = tree.nodes.filter((n) => n.props.testID === "money");
    expect(figures.length).toBeGreaterThan(0);
    for (const figure of figures)
      expect(figure.props.importantForAccessibility).toBe("no");
  });
});

describe("Step 6's preview (setup.md § Step 6, audit S1)", () => {
  it("is the large strip: Reste à dépenser aujourd’hui in amount.display, ink", () => {
    const strip = render(<AlreadyStep />).nodes.find(
      (n) => n.props.testID === "strip",
    );
    expect(strip?.props).toMatchObject({
      label: "Reste à dépenser aujourd’hui",
      kind: "real",
      size: "display",
    });
    expect(typeof strip?.props.amount).toBe("number");
  });
});

// 200 % font (10-accessibility § Text size and zoom; audit round Review
// Focus 4): the amount beside the name squeezed _Titres-restaurant_ until
// Android broke it mid-word. From 130 % (`stacksAt`) the amount goes on its
// own line under the name, inside the row; the edit button stays at the end.
describe.each([
  [1, false],
  [2, true],
] as const)("Step 6's check rows at font scale %s", (scale, under) => {
  beforeEach(() => {
    device.fontScale = scale;
  });
  afterEach(() => {
    device.fontScale = 1;
  });

  it(
    under
      ? "put the amount under the name, the name keeping the row's width"
      : "keep the amount beside the name",
    () => {
      const tree = render(<AlreadyStep />);
      const name = tree.text("Titres-restaurant");
      expect(name.props.numberOfLines).toBeUndefined();
      const money = tree.nodes.find(
        (n) => n.type === "Text" && n.text === "money:18000",
      );
      if (!money) throw new Error("no amount");
      const column = tree.parentOf(name);
      if (under) {
        expect(tree.commonParent(name, money).id).toBe(column.id);
        expect(name.id).toBeLessThan(money.id);
      } else {
        expect(tree.commonParent(name, money).id).not.toBe(column.id);
      }
    },
  );
});
