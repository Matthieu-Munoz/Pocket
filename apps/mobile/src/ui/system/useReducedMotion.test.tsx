import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const phone = vi.hoisted(() => ({
  startedReduced: false,
  read: Promise.withResolvers<boolean>(),
  remove: vi.fn(),
  listen: vi.fn(),
  change: (_: boolean) => {},
}));
vi.mock("react-native", () => ({
  AccessibilityInfo: {
    isReduceMotionEnabled: () => phone.read.promise,
    addEventListener: (name: string, handler: typeof phone.change) => {
      expect(name).toBe("reduceMotionChanged");
      phone.listen();
      phone.change = handler;
      return { remove: phone.remove };
    },
  },
}));
vi.mock("react-native-reanimated", () => ({
  useReducedMotion: () => phone.startedReduced,
}));

/** The module under test, its store as at the app's start. */
let app: typeof import("./useReducedMotion");
/** What each part has read, render after render. */
const seen: Record<string, boolean[]> = {};
function Part({ name, initial }: { name: string; initial?: boolean }) {
  const reduced = app.useReducedMotion(initial);
  seen[name] = [...(seen[name] ?? []), reduced];
  return null;
}

beforeEach(async () => {
  vi.resetModules();
  app = await import("./useReducedMotion");
  for (const name of Object.keys(seen)) delete seen[name];
  phone.startedReduced = false;
  phone.read = Promise.withResolvers<boolean>();
  phone.remove.mockClear();
  phone.listen.mockClear();
});

it("is right on the very first render, before Android answers", async () => {
  phone.startedReduced = true;
  const root = await mount(<Part name="a" />);
  expect(seen.a).toEqual([true]);
  await root.unmount();
});

it("follows the setting live, over a first read that comes late", async () => {
  const root = await mount(<Part name="a" initial />);
  // The caller's own seed, until the phone says otherwise.
  expect(seen.a?.at(-1)).toBe(true);
  await live(() => phone.change(false));
  expect(seen.a?.at(-1)).toBe(false);
  await live(() => phone.read.resolve(true));
  expect(seen.a?.at(-1)).toBe(false);
  await live(() => phone.change(true));
  expect(seen.a?.at(-1)).toBe(true);
  await root.unmount();
});

it("is one store: one subscription, and a late component starts from the live value", async () => {
  const root = await mount(<Part key="a" name="a" />);
  await live(() => phone.change(true));
  await root.rerender([<Part key="a" name="a" />, <Part key="b" name="b" />]);
  expect(seen.b).toEqual([true]);
  expect(phone.listen).toHaveBeenCalledOnce();
  await root.unmount();
  expect(phone.remove).toHaveBeenCalledOnce();
});
