// Setup's bar (onboarding design § Setup): each segment goes to its new
// colour from its own, Remove animations included, and nothing of it is read:
// the step's title says _Étape 2 sur 4_.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import { drawn, moves, phone, reset } from "@/test/motion-host";
import { flatten } from "@/test/native-host";
import { themeFor } from "../theme-map";

const buttons = vi.hoisted(() => [] as { icon: string; label: string }[]);
const look = vi.hoisted(() => ({ scheme: "light" as "light" | "dark" }));

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/IconButton", () => ({
  IconButton: ({ icon, label }: { icon: string; label: string }) => {
    buttons.push({ icon, label });
    return null;
  },
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor(look.scheme) };
});

const { StepBar } = await import("./StepBar");
const none = () => {};
const { pocket, group } = themeFor("light");
const segments = () =>
  drawn
    .map((d) => flatten(d.props.style))
    .filter((s) => s.height === 6 && s.flex === 1);

beforeEach(() => {
  reset();
  buttons.length = 0;
});
afterEach(() => {
  look.scheme = "light";
});

describe("setup's bar", () => {
  it("done, now and next, at the prototype's sizes", async () => {
    const root = await mount(<StepBar step="accounts" onClose={none} />);
    expect(segments().map((s) => s.backgroundColor)).toEqual([
      pocket.ink,
      pocket.highlight,
      pocket.divider,
      pocket.divider,
    ]);
    expect(segments()[0]?.borderRadius).toBe(3);
    const bar = drawn
      .map((d) => flatten(d.props.style))
      .find((s) => s.height === 56);
    expect(bar).toMatchObject({ paddingStart: 4, paddingEnd: 8, gap: 4 });
    // The highlighter's edge, on light paper only.
    const edges = () =>
      drawn
        .map((d) => flatten(d.props.style))
        .filter((s) => s.borderWidth === 1);
    expect(edges().map((s) => [s.borderColor, s.opacity])).toEqual(
      [0, 1, 0, 0].map((o) => [group("mimosa").edge, o]),
    );
    reset();
    look.scheme = "dark";
    await root.rerender(<StepBar step="accounts" onClose={none} />);
    expect(edges()).toEqual([]);
    await root.unmount();
  });

  it("the mark fades from each segment's own resting colour", async () => {
    for (const reduced of [false, true]) {
      const root = await mount(<StepBar step="accounts" onClose={none} />);
      reset();
      phone.reduced = reduced;
      await root.rerender(<StepBar step="lines" onClose={none} />);
      // As the new step first draws: where the last one left them.
      expect(segments().map((s) => s.backgroundColor)).toEqual([
        pocket.ink,
        pocket.highlight,
        pocket.divider,
        pocket.divider,
      ]);
      const tints = moves.filter((m) => String(m.to).startsWith("#"));
      expect(tints.map((m) => m.to)).toEqual([pocket.ink, pocket.highlight]);
      expect(
        tints.every(
          (m) => m.how === "spring" && m.config.reduceMotion === "never",
        ),
      ).toBe(true);
      await root.unmount();
    }
  });

  it("the segments are not read", async () => {
    const root = await mount(<StepBar step="lines" onClose={none} />);
    const track = drawn.find((d) => flatten(d.props.style).gap === 5);
    expect(track?.props.importantForAccessibility).toBe("no-hide-descendants");
    await root.unmount();
  });

  it("no step before the first, its place kept; the restart only goes back", async () => {
    const first = await mount(<StepBar step="start-day" onClose={none} />);
    expect(buttons.map((b) => b.label)).toEqual(["Terminer plus tard"]);
    expect(drawn.some((d) => flatten(d.props.style).width === 48)).toBe(true);
    await first.unmount();
    buttons.length = 0;
    reset();
    const again = await mount(
      <StepBar step="already" restart onBack={none} onClose={none} />,
    );
    expect(buttons).toEqual([{ icon: "arrow_back", label: "Retour" }]);
    expect(segments()).toEqual([]);
    await again.unmount();
  });
});
