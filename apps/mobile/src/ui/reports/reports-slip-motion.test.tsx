// Rapports' slip (`reports.slip.leave`): its month is closed on another page,
// so it goes down behind the pocket once the report shows again.
import { motion } from "@pocket/tokens";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { layOutAll } from "@/test/lay-out-all";
import { live, mount } from "@/test/live-render";
import { leavingTexts, moves, phone, played, reset } from "@/test/motion-host";
import { noteOwnChange } from "../own-change";

const screen = vi.hoisted(() => ({ focused: true, chosen: true }));
vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ ...screen }),
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../objects/Pocket", () => ({
  Pocket: (p: { slips: ReactNode }) => p.slips,
}));
vi.mock("../objects/PocketClose", () => ({ PocketClose: () => null }));
vi.mock("../objects/SlantedLevel", () => ({ SlantedLevel: () => null }));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/RingPressable", () => ({ RingPressable: () => null }));
vi.mock("../ahead/Forecast", () => ({ Reader: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { ReportsPocket } = await import("./ReportsPocket");
type Props = Parameters<typeof ReportsPocket>[0];
const pocket = (open: boolean) => (
  <ReportsPocket
    {...({
      view: { columns: [] },
      text: {},
      selected: null,
      slip: open
        ? { title: "Novembre", detail: "À clôturer", button: "Clôturer" }
        : null,
      onClose: () => {},
      onSelect: () => {},
    } as unknown as Props)}
  />
);

beforeEach(() => {
  vi.useFakeTimers();
  reset();
  screen.focused = true;
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

it("goes down behind the pocket when the report shows again", async () => {
  const root = await mount(pocket(true));
  await layOutAll();
  screen.focused = false;
  await root.rerender(pocket(true));
  moves.length = 0;
  noteOwnChange();
  await root.rerender(pocket(false));
  expect(moves).toEqual([]);
  await live(() => vi.advanceTimersByTime(1000));
  screen.focused = true;
  await root.rerender(pocket(false));
  expect(leavingTexts()).toContain("Novembre");
  expect(moves.filter((m) => m.how === "timing")).toMatchObject([
    { to: 0, config: { duration: motion.budget.slipFall } },
  ]);
  await root.unmount();
});

it("closed by a sync, it only fades", async () => {
  const root = await mount(pocket(true));
  await layOutAll();
  moves.length = 0;
  await root.rerender(pocket(false));
  expect(played()).toEqual([["spring", 0]]);
  await root.unmount();
});
