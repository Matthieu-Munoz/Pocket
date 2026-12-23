// À venir's and Abonnements' slip (`ahead.slip.leave`): with the person's own
// save it goes down behind the pocket and comes up from there; a sync fades it.
import type { MonthKey } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { layOutAll } from "@/test/lay-out-all";
import { live, mount } from "@/test/live-render";
import { leavingTexts, moves, phone, played, reset } from "@/test/motion-host";
import { noteOwnChange } from "../own-change";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("@/data/local-store/device", () => ({ localController: {} }));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../plan/local-api", () => ({}));
vi.mock("../objects/Pocket", () => ({
  Pocket: (p: { slips: ReactNode }) => p.slips,
}));
vi.mock("../objects/FadedHatch", () => ({ FadedHatch: () => null }));
vi.mock("../objects/SlantedLevel", () => ({ SlantedLevel: () => null }));
vi.mock("../objects/PocketClose", () => ({ PocketClose: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/RingPressable", () => ({ RingPressable: () => null }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { ForecastPocket } = await import("./Forecast");
const chart = {
  columns: [{ month: "2026-12" as MonthKey, value: 1, yellow: 0 }],
  label: "Marge",
  amount: 100,
  note: "",
};
const pocket = (slip: string | null) => (
  <ForecastPocket
    chart={chart}
    index={null}
    read={() => {}}
    slips={slip ? <Text>{slip}</Text> : null}
  />
);
const { slipFall, slipLift } = motion.budget;

beforeEach(() => {
  vi.useFakeTimers();
  reset();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

it("goes down behind the pocket on their save, and comes back up from there", async () => {
  const root = await mount(pocket("Mars"));
  expect(moves).toEqual([]);
  await layOutAll();
  moves.length = 0;
  noteOwnChange();
  await root.rerender(pocket(null));
  expect(leavingTexts()).toContain("Mars");
  expect(moves.filter((m) => m.how === "timing")).toMatchObject([
    { to: 0, config: { duration: slipFall } },
  ]);
  await live(() => vi.advanceTimersByTime(1000));
  moves.length = 0;
  noteOwnChange();
  await root.rerender(pocket("Mars"));
  await layOutAll();
  expect(moves.filter((m) => m.how === "timing")).toMatchObject([
    { to: 240, config: { duration: slipLift } },
  ]);
  await root.unmount();
});

it("a sync's only fades", async () => {
  const root = await mount(pocket("Mars"));
  await layOutAll();
  moves.length = 0;
  await root.rerender(pocket(null));
  expect(played()).toEqual([["spring", 0]]);
  await root.unmount();
});
