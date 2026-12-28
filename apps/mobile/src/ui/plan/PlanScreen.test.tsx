// Plan's own wiring of the shared motion parts (AS2, AS3, AS13, AS14): it
// arrives once its content is there and never on the way back from another
// view of the tab; the month goes through `SharedAxis` in both modes.
import type { IsoDate, MonthKey } from "@pocket/shared";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { type WorldStore, worldStore } from "../home/test-store";
import { sharedMonth } from "../shared-month";

type Props = Record<string, unknown> & { children?: ReactNode };
const at = vi.hoisted(() => ({
  world: null as WorldStore | null,
  screen: { focused: true, chosen: true },
  arrival: [] as unknown[],
  axis: {} as Record<string, unknown>,
  board: {} as Record<string, unknown>,
  slip: {} as Record<string, unknown>,
  opened: vi.fn(),
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("@/data/local-store/device", () => ({
  localController: () => at.world?.controller,
}));
vi.mock("@/data/today", async (real) => ({
  ...(await real<typeof import("@/data/today")>()),
  deviceToday: () => "2026-12-10",
}));
const nothing = () => null;
const pass = ({ children }: Props) => children;
vi.mock("../ahead/view-switch", () => ({ takeViewSwitch: () => 0 }));
vi.mock("../activity/routes", () => ({ openAfterClose() {} }));
vi.mock("../bars/chrome", () => ({ useBackToNow() {} }));
vi.mock("../bars/Headers", () => ({ HomeHeader: nothing }));
vi.mock("../bars/MonthNote", () => ({ MonthNote: nothing }));
vi.mock("../system/Button", () => ({ Button: nothing }));
vi.mock("../system/ConfirmDialog", () => ({ ConfirmDialog: nothing }));
vi.mock("../system/haptics", () => ({ haptic() {} }));
vi.mock("../system/IconButton", () => ({ IconButton: nothing }));
vi.mock("../system/OverflowMenu", () => ({
  BAR_MENU_ANCHOR: {},
  OverflowMenu: nothing,
}));
vi.mock("../system/Refreshable", () => ({ Refreshable: pass }));
vi.mock("../system/Screen", () => ({
  Screen: pass,
  ScreenScrollView: pass,
  useScreenScrollY: () => null,
}));
vi.mock("../pocket/EmptyState", () => ({ EmptyState: nothing }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ ...at.screen }),
}));
vi.mock("../system/Arrive", () => ({
  Arrival: (p: Props) => {
    at.arrival.push(p.ready);
    return p.children;
  },
}));
vi.mock("../system/SharedAxis", () => ({
  SharedAxis: (p: Props) => {
    at.axis = p;
    return p.children;
  },
}));
vi.mock("./GroupActions", () => ({
  openGroup() {},
  useGroupActions: () => ({ dialog: null, groupMenu: () => [] }),
}));
vi.mock("../discover/DiscoveryMouth", () => ({
  DiscoveryMouth: (p: Props) => {
    at.slip = p;
    return null;
  },
}));
vi.mock("./PlanBoard", () => ({
  Board: (p: Props) => {
    at.board = p;
    return (p.discovery as (figure: unknown) => ReactNode)({ current: null });
  },
  openLine: at.opened,
}));
vi.mock("../pocket/MoveSheet", () => ({ MoveSheetHost: nothing }));
vi.mock("./useOnline", () => ({ writeErrorMessage: String }));
vi.mock("./PlanSkeleton", () => ({ PlanSkeleton: nothing }));

const { PlanScreen } = await import("./PlanScreen");

const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;

beforeEach(async () => {
  at.world = await worldStore("2026-12-10" as IsoDate);
  at.arrival = [];
  at.screen = { focused: true, chosen: true };
  sharedMonth.set(null);
});

it("arrives when it is opened", async () => {
  const root = await mount(<PlanScreen position={{ current: null }} />);
  expect(at.arrival[0]).toBe(true);
  await root.unmount();
});

it("back from another view of the tab it is still, and arrives after another tab", async () => {
  const position = { current: { month: DEC, y: 0 } };
  const plan = () => <PlanScreen position={position} />;
  const root = await mount(plan());
  expect(at.arrival.every((ready) => ready === false)).toBe(true);
  at.screen = { focused: false, chosen: false };
  await root.rerender(plan());
  at.screen = { focused: true, chosen: true };
  await root.rerender(plan());
  expect(at.arrival.at(-1)).toBe(true);
  await root.unmount();
});

it("a month goes through the shared axis, by the way time goes", async () => {
  const root = await mount(<PlanScreen position={{ current: null }} />);
  expect(at.axis.at).toBe(DEC);
  const direction = at.axis.direction as (a: string, b: string) => number;
  expect([direction(DEC, JAN), direction(JAN, DEC)]).toEqual([1, -1]);
  await live(() => sharedMonth.set(JAN));
  expect(at.axis.at).toBe(JAN);
  expect(at.board).toMatchObject({ month: JAN, own: false, saved: null });
  await root.unmount();
  sharedMonth.set(null);
});

it("the discovery slip opens a line whose amount can differ for a month, and leaves a month that is over", async () => {
  const root = await mount(<PlanScreen position={{ current: null }} />);
  expect(at.slip).toMatchObject({ screen: "plan", off: false });
  (at.slip.onOpen as () => void)();
  const id = at.opened.mock.calls[0]?.[0];
  const line = at.world?.store.state.get("line", id);
  expect(line?.kind).toBe("spending");
  expect(["monthly", "weekly"]).toContain(line?.frequency);
  await live(() => sharedMonth.set("2026-11" as MonthKey));
  expect(at.slip.off).toBe(true);
  await root.unmount();
  sharedMonth.set(null);
});
