import type { FilledPocketView, Id } from "@pocket/shared";
import { motion, pocket, size } from "@pocket/tokens";
import { beforeEach, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import { flatten, render } from "@/test/native-host";
import { FilledPocket, FilledPocketArt } from "./FilledPocket";
import { drawn, last, motionOff } from "./testing";

const host = vi.hoisted(() => ({
  highContrast: false,
  icon: vi.fn(),
  timing: vi.fn((value: number, _settings: unknown) => value),
}));
vi.mock("react-native", () => import("./testing").then((m) => m.reactNative));
vi.mock("react-native-reanimated", async () => {
  const { reanimated } = await import("./testing");
  return {
    ...(await reanimated()),
    useAnimatedProps: (read: () => unknown) => read,
    withTiming: host.timing,
  };
});
vi.mock("react-native-svg", () => import("./testing").then((m) => m.svg));
vi.mock("../system/Icon", () => ({ Icon: host.icon }));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return {
    useTheme: () => themeFor(host.highContrast ? "highContrastDark" : "light"),
  };
});

const view = {
  id: "v" as Id,
  name: "Voyage",
  icon: "flight",
  color: "mimosa",
  amount: "1 800 €",
  goal: "sur 3 000 €",
  level: 0.6,
  spoken: "Voyage, 1 800 euros sur 3 000 euros",
} satisfies FilledPocketView;
const art = (laterLevel: number | null) => (
  <FilledPocketArt variant="detail" view={view} laterLevel={laterLevel} />
);
const projected = () =>
  (
    last((p, t) => t === "Rect" && p.fillOpacity === 0.45)
      .animatedProps as () => { y: number; height: number }
  )();
const lid = () =>
  drawn
    .map(({ props }) => flatten(props.style))
    .find((style) => style.backgroundColor === pocket.light.heroSwipe);
const svg = () => last((_, t) => t === "Svg");
beforeEach(() => {
  drawn.length = 0;
  vi.clearAllMocks();
  host.highContrast = false;
  motionOff.current = false;
});

it("keeps Home 82 by 64, centred and without a lid, including a full pot", () => {
  render(<FilledPocket view={{ ...view, level: 1 }} onPress={vi.fn()} />);
  expect(svg()).toMatchObject({ width: 82, height: 64 });
  expect(host.icon.mock.calls[0]?.[0].size).toBe(24);
  expect(lid()).toBeUndefined();
  expect(drawn.some(({ props }) => props.fillOpacity === 0.45)).toBe(false);
});

it.each([
  ["list", 84, 22, 12],
  ["detail", 116, 28, 16],
] as const)(
  "fills the %s slot and keeps the lid above the mouth only if requested",
  (variant, height, icon, bottom) => {
    const draw = (lid: boolean) =>
      render(
        <FilledPocketArt
          variant={variant}
          view={{ ...view, level: 1 }}
          lid={lid}
        />,
      );
    draw(false);
    expect(svg()).toMatchObject({ width: "100%", height });
    expect(host.icon.mock.calls[0]?.[0].size).toBe(icon);
    expect(
      drawn.some(({ props }) => flatten(props.style).bottom === bottom),
    ).toBe(true);
    expect(lid()).toBeUndefined();
    draw(true);
    expect(lid()).toMatchObject({
      top: -9,
      height: size.potLid,
      left: "4%",
      right: "4%",
    });
    expect(host.timing).not.toHaveBeenCalled();
  },
);

it("retargets only the pale region, always behind the actual level", async () => {
  const root = await mount(art(0.94));
  expect(projected().y).toBeCloseTo(size.potPage * 0.06);
  expect(projected().height).toBeCloseTo(size.potPage * 0.34);
  expect(host.timing).not.toHaveBeenCalled();
  const actual = () => last((p) => p.testID === "pot-level");
  const at = () => (actual().animatedProps as () => { y: number })().y;
  const first = actual();
  const firstAt = at();
  expect(
    drawn.findIndex(({ props }) => props.fillOpacity === 0.45),
  ).toBeLessThan(drawn.findIndex(({ props }) => props === first));
  await root.rerender(art(1));
  expect(projected().y).toBe(0);
  await root.rerender(art(0.7));
  expect(projected().height).toBeCloseTo(size.potPage * 0.1);
  expect(host.timing).toHaveBeenCalledTimes(2);
  expect(host.timing.mock.calls[1]?.[1]).toMatchObject({
    duration: motion.duration.potProjection,
  });
  expect(at()).toBe(firstAt);
  await root.rerender(art(null));
  expect(projected().height).toBe(0);
  await root.unmount();
});

it("draws the ink edge only above the actual fill and bypasses timing in reduced motion", async () => {
  host.highContrast = true;
  motionOff.current = true;
  const root = await mount(art(0.5));
  const edge = () =>
    (
      last((p, t) => t === "Rect" && p.fill === pocket.highContrastDark.ink)
        .animatedProps as () => { height: number }
    )();
  expect(projected().height).toBe(0);
  expect(edge().height).toBe(0);
  await root.rerender(art(0.8));
  expect(projected().height).toBeCloseTo(size.potPage * 0.2);
  expect(edge().height).toBe(1.5);
  expect(host.timing).not.toHaveBeenCalled();
  await root.unmount();
});

it("a share moves the solid level and the light one alike, on its own length", async () => {
  const share = (level: number, laterLevel: number, own = true) => (
    <FilledPocketArt
      variant="detail"
      view={{ ...view, level }}
      laterLevel={laterLevel}
      trial={{ ms: motion.budget.plan, own }}
    />
  );
  const solid = () =>
    (
      last((p) => p.testID === "pot-level").animatedProps as () => { y: number }
    )().y;
  const root = await mount(share(0.6, 0.6));
  expect(solid()).toBe(projected().y);
  expect(host.timing).not.toHaveBeenCalled();
  // Money taken out: the solid level goes down, the light one stays.
  await root.rerender(share(0.4, 0.6));
  expect(host.timing.mock.calls).toEqual([
    [
      expect.closeTo(size.potPage * 0.6),
      expect.objectContaining({ duration: 450 }),
    ],
  ]);
  expect(projected().y).toBeCloseTo(size.potPage * 0.4);
  // Put back, both are where they were, from one end to the other.
  await root.rerender(share(0.6, 0.8));
  expect(host.timing).toHaveBeenCalledTimes(3);
  // A sync moves neither.
  await root.rerender(share(0.5, 0.7, false));
  expect(host.timing).toHaveBeenCalledTimes(3);
  expect(solid()).toBeCloseTo(size.potPage * 0.5);
  await root.unmount();
});

it("never paints a trial when a sync lowers a pot with no projection", async () => {
  const root = await mount(art(null));
  await root.rerender(
    <FilledPocketArt
      variant="detail"
      view={{ ...view, level: 0.1 }}
      laterLevel={null}
    />,
  );
  expect(host.timing).not.toHaveBeenCalled();
  expect(projected().height).toBe(0);
  await root.unmount();
});

it("still on arrival, then its level goes to the new one; empty, no edge (AF30)", async () => {
  const drawAt = (level: number) => (
    <FilledPocketArt variant="home" view={{ ...view, level }} />
  );
  const y = () =>
    (
      last((p) => p.testID === "pot-level").animatedProps as () => {
        y: number;
      }
    )().y;
  const edge = () =>
    (
      last(
        (p, t) => t === "Rect" && p.testID === undefined && !!p.animatedProps,
      ).animatedProps as () => { height: number }
    )().height;
  const root = await mount(drawAt(0.5));
  expect(y()).toBe(32);
  expect(edge()).toBe(2);
  await root.rerender(drawAt(0));
  expect(y()).toBe(64);
  expect(edge()).toBe(0);
  expect(host.timing).not.toHaveBeenCalled();
  await root.unmount();
});

it("lets its name take what the row leaves, so the amounts share a line (FH-07)", () => {
  const tree = render(<FilledPocket view={view} onPress={vi.fn()} />);
  const name = tree.nodes.find((n) => n.props.testID === "pot-name");
  expect(name?.style.flexGrow).toBe(1);
  expect(tree.parentOf(name as never).style.flexGrow).toBe(1);
});
