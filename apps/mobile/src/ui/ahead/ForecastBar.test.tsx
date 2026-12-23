// ForecastBar's amount (À venir's months, Abonnements' lines): set from the
// cents, its thousands widened (03-typography § Money, audit AS-01), and
// spoken from the cents as the planned amount it is styled as, never from the shown U+202F string (10-accessibility
// § Money, AS-05).
import { formatMoney } from "@pocket/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    ReduceMotion: { Never: "never" },
    Easing: { bezier: () => () => 0 },
    useSharedValue: (value: number) => ({ value }),
    useAnimatedStyle: (fn: () => unknown) => fn(),
    withSpring: (n: number) => n,
    withTiming: (n: number) => n,
  };
});
vi.mock("@/data/local-store/device", () => ({ localController: {} }));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
}));
vi.mock("../plan/local-api", () => ({ runOn: () => undefined }));
vi.mock("../objects/FadedHatch", () => ({ FadedHatch: () => null }));
vi.mock("../objects/Pocket", () => ({ Pocket: () => null }));
vi.mock("../objects/SlantedLevel", () => ({ SlantedLevel: () => null }));
vi.mock("../objects/Unfold", () => ({
  Unfold: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../system/RingPressable", async () => ({
  RingPressable: (await import("@/test/native-host")).Pressable,
}));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { ForecastBar } = await import("./Forecast");

function bar(cents: number, suffix?: string, spokenSuffix?: string) {
  return render(
    <ForecastBar
      name="Mars"
      hint="Vacances"
      ratio={0.5}
      cents={cents}
      suffix={suffix}
      spokenSuffix={spokenSuffix}
      open={false}
      onPress={() => {}}
    >
      {null}
    </ForecastBar>,
  );
}

describe("ForecastBar's amount", () => {
  it("widens the thousands of a 1 250,00 € margin", () => {
    const tree = bar(125000);
    expect(tree.text(formatMoney(125000))).toBeDefined();
  });

  it("is spoken from the cents, not the shown string", () => {
    const row = bar(125000).nodes.find(
      (n) => n.props.testID === "forecast-row",
    );
    const label = String(row?.props.accessibilityLabel);
    expect(label).toBe("Mars, Vacances, 1250 euros prévus");
    expect(label).not.toMatch(/ |€/);
  });

  it("keeps a frequency after the amount, lighter, shown with its slash, spoken in words", () => {
    const tree = bar(129900, " / an", "par an");
    // The lock's `.end small`: 14, regular, where the amount is heavier.
    expect(tree.text(" / an").style).toMatchObject({
      fontFamily: "PocketText-Regular",
      fontSize: 14,
    });
    const row = tree.nodes.find((n) => n.props.testID === "forecast-row");
    expect(row?.props.accessibilityLabel).toBe(
      "Mars, Vacances, 1299 euros prévus par an",
    );
  });

  it("never reads the visual suffix's slash", () => {
    const row = bar(4500, " / 3 mois", "tous les 3 mois").nodes.find(
      (n) => n.props.testID === "forecast-row",
    );
    expect(row?.props.accessibilityLabel).toBe(
      "Mars, Vacances, 45 euros prévus tous les 3 mois",
    );
    expect(String(row?.props.accessibilityLabel)).not.toMatch(/\//);
  });
});
