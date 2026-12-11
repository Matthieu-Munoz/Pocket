// The back-to-now accessory (bars spec § Back-to-now accessory) at large
// text: its label stops growing at 1.15, the dock label's cap, so the pill
// stays about 200dp wide at 200 % instead of spanning the screen (owner,
// gaps after round 2, option A). The spoken label is the full name.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: { View, Text },
    ReduceMotion: { Never: "never" },
    withSpring: (value: unknown) => value,
  };
});
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return { Icon: ({ name }: { name: string }) => <View icon={name} /> };
});
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { BackToNowAccessory } = await import("./BackToNowAccessory");
const { DOCK_LABEL_SCALE_CAP } = await import("./dock-geometry");

describe("BackToNowAccessory", () => {
  let pressed = 0;
  beforeEach(() => {
    pressed = 0;
  });

  it("caps its label's font scale at the dock label's 1.15, on one line", () => {
    const tree = render(
      <BackToNowAccessory
        label="Revenir à décembre"
        bottom={120}
        onPress={() => pressed++}
      />,
    );
    const label = tree.text("Revenir à décembre");
    expect(DOCK_LABEL_SCALE_CAP).toBe(1.15);
    expect(label.props.maxFontSizeMultiplier).toBe(DOCK_LABEL_SCALE_CAP);
    expect(label.props.numberOfLines).toBe(1);
  });

  it("is a button named by its label", () => {
    const tree = render(
      <BackToNowAccessory
        label="Revenir à décembre"
        bottom={120}
        onPress={() => pressed++}
      />,
    );
    const button = tree.nodes.find((n) => n.type === "Pressable");
    if (!button) throw new Error("no button");
    expect(button.props.accessibilityRole).toBe("button");
    expect(button.props.accessibilityLabel).toBe("Revenir à décembre");
    (button.props.onPress as () => void)();
    expect(pressed).toBe(1);
  });
});
