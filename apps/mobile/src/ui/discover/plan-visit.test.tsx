// Plan's visits, counted for its discovery slip (onboarding round, decision
// 12: it waits for the second).
import { beforeEach, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import { changeDiscovery, readDiscovery } from "./device-record";

const at = vi.hoisted(() => ({ chosen: true, budget: true }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("@/data/local-store", () => ({ useBundle: () => at.budget }));
vi.mock("../home/purchase", () => ({ hasBudget: () => at.budget }));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: at.chosen, chosen: at.chosen }),
}));
const { usePlanVisit } = await import("./plan-visit");
function Tab({ lines }: { lines: boolean }) {
  usePlanVisit(lines);
  return null;
}
const visits = () => readDiscovery().plan;

beforeEach(() => {
  at.chosen = true;
  at.budget = true;
  changeDiscovery((r) => ({ ...r, plan: 0 }));
});

it("counts one a visit of the tab, whatever it shows meanwhile", async () => {
  const root = await mount(<Tab lines />);
  expect(visits()).toBe(1);
  await root.rerender(<Tab lines={false} />);
  await root.rerender(<Tab lines />);
  expect(visits()).toBe(1);
  at.chosen = false;
  await root.rerender(<Tab lines />);
  at.chosen = true;
  await root.rerender(<Tab lines />);
  expect(visits()).toBe(2);
  await root.unmount();
});

it("not for another view of the tab, nor before there is a budget", async () => {
  const root = await mount(<Tab lines={false} />);
  expect(visits()).toBe(0);
  await root.unmount();
  at.budget = false;
  const none = await mount(<Tab lines />);
  expect(visits()).toBe(0);
  await none.unmount();
});
