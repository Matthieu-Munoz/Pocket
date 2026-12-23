// The version row in motion (AS43): what it says and offers fades in place as
// the update goes on, the percent counts in its own line, and the action
// stays one button.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  drawn,
  leavingTexts,
  moves,
  phone,
  played,
  reset,
  shownTexts,
} from "@/test/motion-host";
import type { UpdateStatus } from "./model";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => ({
    ...m.reanimated,
    withSequence: (...all: unknown[]) => all.at(-1),
  })),
);
vi.mock("@/ui/system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});
const button = vi.hoisted(() => ({ mounts: 0 }));
vi.mock("@/ui/system/Button", async () => {
  const { useEffect } = await import("react");
  const { Text } = await import("react-native");
  return {
    Button: (p: { label: string }) => {
      useEffect(() => void button.mounts++, []);
      return <Text>{p.label}</Text>;
    },
  };
});
vi.mock("@/ui/plan/useOnline", () => ({ useOnline: () => true }));
vi.mock("@/ui/system/snackbar", () => ({ useSnackbar: () => ({}) }));
vi.mock("./device", () => ({ updater: () => null, INSTALLED: {} }));

const { VersionRowContent } = await import("./VersionRow");
const R = { versionCode: 101 } as never;
const row = (status: UpdateStatus, online = true) => (
  <VersionRowContent
    label="Pocket"
    status={status}
    online={online}
    onAction={() => {}}
  />
);
const upToDate = { kind: "upToDate" } as UpdateStatus;
const available = { kind: "available", release: R } as UpdateStatus;
const at = (percent: number) =>
  ({ kind: "downloading", release: R, percent }) as UpdateStatus;
/** Everything drawn is laid out, so that what goes takes its time. */
const layOutAll = () =>
  live(() => {
    for (const { type, props } of [...drawn])
      if (type === "View" && typeof props.onLayout === "function")
        props.onLayout({ nativeEvent: { layout: { height: 20 } } });
  });
const later = () => live(() => vi.advanceTimersByTime(1000));

beforeEach(() => {
  vi.useFakeTimers();
  reset();
  button.mounts = 0;
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

it("is still as it opens", async () => {
  const root = await mount(row(available, false));
  expect(moves).toEqual([]);
  await root.unmount();
});

it("a new state cross-fades, its action the same button", async () => {
  const root = await mount(row(upToDate));
  await root.rerender(row(available));
  expect(leavingTexts()).toContain("À jour");
  expect(shownTexts()).toContain("Nouvelle version disponible");
  expect(moves.every((m) => m.how === "spring")).toBe(true);
  await later();
  expect(button.mounts).toBe(1);
  await root.unmount();
});

it("the action fades as the download starts; its percent only counts", async () => {
  const root = await mount(row(available));
  await layOutAll();
  await root.rerender(row(at(0)));
  expect(leavingTexts()).toContain("Installer");
  await later();
  played();
  drawn.length = 0;
  await root.rerender(row(at(42)));
  expect(shownTexts().at(-1)).toMatch(/42/);
  expect(played()).toEqual([]);
  await root.unmount();
});

it("_Disponible en ligne_ fades in, and out with its words", async () => {
  const root = await mount(row(available));
  await root.rerender(row(available, false));
  expect(shownTexts()).toContain("Disponible en ligne");
  expect(played()).toEqual([["spring", 1]]);
  await layOutAll();
  await root.rerender(row(available));
  expect(leavingTexts()).toContain("Disponible en ligne");
  expect(played()).toEqual([["spring", 0]]);
  await later();
  await root.unmount();
});
