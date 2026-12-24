// What the board leads to: the slip that covers a short month (PL-04), every
// change and the month it is in (PL-10, PL-11), the lines that start later
// (PL-15).
import {
  type IsoDate,
  type Line,
  type MonthKey,
  monthInputFor,
  type PlanBoard,
  type PlanChange,
  planBoard,
} from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, phone, reset, shownTexts } from "@/test/motion-host";

const seen = vi.hoisted(() => ({
  presses: new Map<string, () => void>(),
  expanded: new Map<string, boolean | undefined>(),
  pushed: [] as unknown[],
  sheets: 0,
}));
vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("expo-router", () => ({
  router: { push: (to: unknown) => seen.pushed.push(to) },
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
const nothing = () => null;
vi.mock("../ahead/open-month", () => ({ aheadOrigin: { set() {} } }));
vi.mock("../objects/Pocket", () => ({
  Pocket: (p: { slips: ReactNode }) => p.slips,
}));
vi.mock("../objects/SpendingBar", () => ({ SourceBar: nothing }));
vi.mock("../objects/PocketFigure", () => ({ PocketFigure: nothing }));
vi.mock("./PlanSplit", () => ({ PlanSplit: nothing, limitWords: () => "" }));
vi.mock("./PlanBar", () => ({ PlanBar: nothing }));
vi.mock("../system/Button", async () => {
  const { Text } = await import("react-native");
  return {
    Button: (p: { label: string; expanded?: boolean; onPress: () => void }) => {
      seen.presses.set(p.label, p.onPress);
      seen.expanded.set(p.label, p.expanded);
      return <Text>{p.label}</Text>;
    },
  };
});
vi.mock("../system/FormSheet", () => ({
  FormSheet: () => {
    seen.sheets += 1;
    return null;
  },
}));
vi.mock("../system/haptics", () => ({ haptic() {} }));
vi.mock("../system/Icon", () => ({ Icon: nothing }));
vi.mock("../system/OverflowMenu", () => ({ OverflowMenu: nothing }));
vi.mock("../system/RingPressable", () => ({
  RingPressable: (p: {
    accessibilityLabel?: string;
    onPress: () => void;
    children: ReactNode;
  }) => {
    if (p.accessibilityLabel) seen.presses.set(p.accessibilityLabel, p.onPress);
    return p.children;
  },
}));

vi.mock("./board-data", () => ({
  euros: (cents: number) => String(cents),
  monthLabel: (m: string) => m,
}));

const { Board } = await import("./PlanBoard");
const { PLAN_COPY } = await import("./copy");
const { changeSpoken } = await import("./board-spoken");
const { sharedMonth } = await import("../shared-month");

const DEC = "2026-12" as MonthKey;
const whole = planBoard(
  monthInputFor(stateFromWorld(W), DEC),
  "2026-12-10" as IsoDate,
);
const line = whole.sections.flatMap((s) => s.clusters).flatMap((c) => c.rows)[0]
  ?.line as Line;
const change = (n: number): PlanChange =>
  ({
    month: `2027-${String(n).padStart(2, "0")}`,
    line: { ...line, id: `line${n}`, name: `Ligne ${n}` },
    hint: null,
    amountLabel: `${n} €`,
  }) as unknown as PlanChange;
const ten = Array.from({ length: 10 }, (_, i) => change(i + 1));

const scrolled: { y: number }[] = [];
const shown = (over: Partial<PlanBoard>, lines: Line[] = []) => (
  <Board
    board={{ ...whole, short: null, changes: [], ...over }}
    month={DEC}
    current={DEC}
    groups={[]}
    lines={lines}
    saved={null}
    saves={0}
    own={false}
    scroll={
      {
        current: { scrollTo: (to: { y: number }) => scrolled.push(to) },
      } as never
    }
    choose={() => {}}
    add={() => {}}
    menu={() => []}
  />
);
const press = (label: string) =>
  live(() => {
    const run = seen.presses.get(label);
    if (!run) throw new Error(`no ${label}`);
    run();
  });

beforeEach(() => {
  seen.presses.clear();
  seen.expanded.clear();
  seen.pushed.length = seen.sheets = scrolled.length = 0;
  sharedMonth.set(null);
  reset();
});

it("a short month no line can cover says _Voir_ and goes to the income, with no empty sheet", async () => {
  const tight = {
    short: { month: DEC, margin: -5000 },
    pocket: { ...whole.pocket, margin: -5000 },
  } as Partial<PlanBoard>;
  const root = await mount(shown({ ...tight, cover: [] }));
  expect(shownTexts()).toContain(PLAN_COPY.adjustPlan);
  expect(shownTexts()).not.toContain(PLAN_COPY.choose);
  // Every view that waits for its place gets one.
  await live(() => {
    for (const { type, props } of [...drawn])
      if (type === "View" && typeof props.onLayout === "function")
        (props.onLayout as (e: unknown) => void)({
          nativeEvent: { layout: { x: 0, y: 120, width: 320, height: 48 } },
        });
  });
  await press(PLAN_COPY.see);
  expect(seen.sheets).toBe(0);
  expect(scrolled).toEqual([{ y: 120, animated: true }]);
  await root.unmount();
  reset();
  const cover = [
    { line, amount: 9000, carried: 0, spoken: "", ratio: 1 },
  ] as unknown as PlanBoard["cover"];
  const other = await mount(shown({ ...tight, cover }));
  expect(shownTexts()).toContain(PLAN_COPY.choose);
  await other.unmount();
});

it("_Ce qui change_ shows eight, then all of them", async () => {
  const root = await mount(shown({ changes: ten }));
  expect(shownTexts()).toContain("Ligne 8");
  expect(shownTexts()).not.toContain("Ligne 9");
  expect(seen.expanded.get(PLAN_COPY.seeAll)).toBe(false);
  await press(PLAN_COPY.seeAll);
  expect(shownTexts()).toEqual(
    expect.arrayContaining(["Ligne 9", "Ligne 10", PLAN_COPY.seeLess]),
  );
  expect(seen.expanded.get(PLAN_COPY.seeLess)).toBe(true);
  await root.unmount();
  reset();
  const few = await mount(shown({ changes: ten.slice(0, 8) }));
  expect(shownTexts()).not.toContain(PLAN_COPY.seeAll);
  await few.unmount();
});

it("a change opens its line in the month it changes, and Plan's month stays for Back", async () => {
  sharedMonth.set(DEC);
  const root = await mount(shown({ changes: ten }));
  await press(changeSpoken(ten[2] as PlanChange));
  expect(seen.pushed).toEqual([
    { pathname: "/plan/line/[id]", params: { id: "line3", month: "2027-03" } },
  ]);
  // Plan and Activité draw this month: Back finds it as it was.
  expect(sharedMonth.get()).toBe(DEC);
  await root.unmount();
});

it("says nothing of later lines in a closed month", async () => {
  const later = {
    ...line,
    id: "later",
    name: "Crèche",
    frequency: "monthly",
    startMonth: "2027-03",
    archivedAt: null,
  } as unknown as Line;
  const root = await mount(shown({ closed: true }, [later]));
  expect(shownTexts().join()).not.toContain("ne commence qu’en");
  await root.unmount();
});

it("says which lines start later, then shows them in its place", async () => {
  const later = ["Crèche", "Cantine"].map((name, i) => ({
    ...line,
    id: `later${i}`,
    name,
    sortOrder: i,
    frequency: "monthly",
    startMonth: "2027-03",
    archivedAt: null,
  })) as unknown as Line[];
  const root = await mount(shown({}, later));
  const says = "2 lignes ne commencent qu’en mars 2027";
  expect(shownTexts()).toContain(says);
  expect(shownTexts()).not.toContain("Crèche · mars 2027");
  await press(says);
  expect(shownTexts()).toEqual(
    expect.arrayContaining(["Crèche · mars 2027", "Cantine · mars 2027"]),
  );
  await press("Crèche · mars 2027");
  expect(seen.pushed).toEqual([
    { pathname: "/plan/line/[id]", params: { id: "later0", month: "2027-03" } },
  ]);
  await root.unmount();
});
