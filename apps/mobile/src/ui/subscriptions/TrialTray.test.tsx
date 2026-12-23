// The trial's tray rises by its own height, keeps its last words while it
// leaves, out of reach, and says when it is gone (`exit`, 150 ms).
import { motion } from "@pocket/tokens";
import { Text } from "react-native";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Props = Record<string, unknown>;
const local = vi.hoisted(() => ({
  reduced: false,
  frame: {} as Props,
  springs: [] as number[],
  times: [] as { to: number; duration?: number }[],
}));

vi.mock("react-native", () =>
  import("../objects/testing").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const m = await (await import("../objects/testing")).reanimated();
  return {
    ...m,
    default: {
      ...m.default,
      View: (p: Props) => {
        local.frame = p;
        return p.children;
      },
    },
    withSpring: (to: number) => {
      local.springs.push(to);
      return to;
    },
    withTiming: (to: number, how?: { duration?: number }) => {
      local.times.push({ to, duration: how?.duration });
      return to;
    },
  };
});
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => local.reduced,
}));

const { TrialTray } = await import("./TrialTray");

const gone = vi.fn();
const tray = (open: boolean) => (
  <TrialTray open={open} onGone={gone}>
    {open ? <Text>Arrêter</Text> : null}
  </TrialTray>
);
const measured = () =>
  live(() =>
    (local.frame.onLayout as (e: unknown) => void)({
      nativeEvent: { layout: { height: 180 } },
    }),
  );

beforeEach(() => {
  local.reduced = false;
  local.springs.length = 0;
  local.times.length = 0;
  gone.mockClear();
});

it("rises once measured, then leaves within the exit with its words", async () => {
  const root = await mount(tray(true));
  await measured();
  expect(local.springs).toEqual([0]);
  await root.rerender(tray(false));
  expect(local.times).toEqual([
    { to: 180, duration: motion.web.exit.duration },
  ]);
  expect(local.frame.pointerEvents).toBe("none");
  expect(local.frame.children).not.toBeNull();
  expect(gone).not.toHaveBeenCalled();
  await live(() => new Promise((r) => setTimeout(r, 200)));
  expect(gone).toHaveBeenCalledOnce();
  await root.unmount();
});

it("asked back on its way out, it stays", async () => {
  const root = await mount(tray(true));
  await measured();
  await root.rerender(tray(false));
  await root.rerender(tray(true));
  await live(() => new Promise((r) => setTimeout(r, 200)));
  expect(gone).not.toHaveBeenCalled();
  expect(local.frame.pointerEvents).toBe("auto");
  await root.unmount();
});

it("reduced motion: it fades and never moves", async () => {
  local.reduced = true;
  const root = await mount(tray(true));
  await measured();
  expect(local.springs).toEqual([1]);
  await root.rerender(tray(false));
  expect(local.times.map((t) => t.to)).toEqual([0]);
  await root.unmount();
});
