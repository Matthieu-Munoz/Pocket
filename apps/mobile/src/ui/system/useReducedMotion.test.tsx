import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { useReducedMotion } from "./useReducedMotion";

const initial = Promise.withResolvers<boolean>();
const remove = vi.fn();
let change: (value: boolean) => void;
vi.mock("react-native", () => ({
  AccessibilityInfo: {
    isReduceMotionEnabled: () => initial.promise,
    addEventListener: (name: string, handler: typeof change) => {
      expect(name).toBe("reduceMotionChanged");
      change = handler;
      return { remove };
    },
  },
}));

let reduced: boolean | undefined;
function Screen() {
  reduced = useReducedMotion(true);
  return null;
}

it("uses the startup preference until a live change supersedes the pending read", async () => {
  const root = await mount(<Screen />);
  expect(reduced).toBe(true);
  await live(() => change(false));
  expect(reduced).toBe(false);
  await live(() => initial.resolve(true));
  expect(reduced).toBe(false);
  await live(() => change(true));
  expect(reduced).toBe(true);
  await root.unmount();
  expect(remove).toHaveBeenCalledOnce();
});
