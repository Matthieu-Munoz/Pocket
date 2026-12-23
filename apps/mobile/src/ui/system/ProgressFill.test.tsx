import { describe, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";

const state = vi.hoisted(() => ({
  reduced: false,
  spring: vi.fn((to: number, _config: unknown) => to),
}));
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => state.reduced,
}));
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    useSharedValue: (value: number) => ({ value }),
    useAnimatedStyle: () => ({}),
    withSpring: state.spring,
  };
});

import { ProgressFill } from "./ProgressFill";

describe("Reported progress", () => {
  it("tracks reports without overshoot and snaps at reset, completion or reduced motion", async () => {
    const at = (percent: number) => (
      <ProgressFill percent={percent} color="#fff" />
    );
    const tree = await mount(at(0));
    try {
      await tree.rerender(at(30));
      expect(state.spring).toHaveBeenLastCalledWith(
        30,
        expect.objectContaining({ overshootClamping: true, mass: 1 }),
      );
      state.spring.mockClear();
      await tree.rerender(at(100));
      expect(state.spring).toHaveBeenLastCalledWith(100, expect.anything());
      state.spring.mockClear();
      await tree.rerender(at(0));
      state.reduced = true;
      await tree.rerender(at(60));
      expect(state.spring).not.toHaveBeenCalled();
    } finally {
      await tree.unmount();
      state.reduced = false;
    }
  });
});
