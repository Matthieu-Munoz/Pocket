// Setup's progress is no TalkBack stop: each step's title says _Étape 3 sur
// 6_. Turning sync off has no such title (its title is the app bar's), so
// there the progress speaks itself (the emulator walk: _Étape 1 sur 3_ was
// never said).
import { describe, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const spring = vi.hoisted(() =>
  vi.fn((color: string, _config: unknown) => color),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    ReduceMotion: { Never: "never" },
    useSharedValue: (value: string) => ({ value }),
    useAnimatedStyle: () => ({}),
    withSpring: spring,
  };
});

it("retargets the highlighted well on skip and back without moving its outline", async () => {
  const { themeFor } = await import("../theme-map");
  const { pocket, colors } = themeFor("light");
  const at = (current: number) => (
    <SetupProgress
      label={String(current)}
      current={current}
      total={2}
      skipped={[1]}
    />
  );
  const tree = await mount(at(1));
  try {
    for (const [step, targets] of [
      [2, [colors.surfaceContainerHigh, pocket.highlight]],
      [1, [pocket.highlight, colors.surfaceContainerHigh]],
    ] as const) {
      spring.mockClear();
      await tree.rerender(at(step));
      expect(spring.mock.calls.map(([color]) => color)).toEqual(targets);
      expect(spring).toHaveBeenCalledWith(
        pocket.highlight,
        expect.objectContaining({ mass: 1, reduceMotion: "never" }),
      );
    }
  } finally {
    await tree.unmount();
  }
});

const { SetupProgress } = await import("./SetupProgress");

const root = (spoken?: boolean) =>
  render(
    <SetupProgress
      label="Étape 1 sur 3"
      current={1}
      total={3}
      skipped={[]}
      spoken={spoken}
    />,
  ).nodes[0];

describe("SetupProgress under TalkBack", () => {
  it("setup: hidden, the step's title says it", () => {
    expect(root()?.props.importantForAccessibility).toBe("no-hide-descendants");
  });

  it("spoken: one stop that says the step", () => {
    const node = root(true);
    expect(node?.props.accessible).toBe(true);
    expect(node?.props.accessibilityLabel).toBe("Étape 1 sur 3");
    expect(node?.props.importantForAccessibility).not.toBe(
      "no-hide-descendants",
    );
  });
});
