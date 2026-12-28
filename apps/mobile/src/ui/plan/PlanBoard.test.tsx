// What moves on Plan's board, and for whom (motion round, M4; AS1, AS8,
// AS9): a tap folds a group both ways, the person's own line opens and
// closes its height, a sync's only fades, and nothing plays on a redraw.
import {
  type IsoDate,
  type MonthKey,
  monthInputFor,
  type PlanBoard,
  type PlanCluster,
  planBoard,
} from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { motion } from "@pocket/tokens";
import { cloneElement, type ReactNode } from "react";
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

const bars = vi.hoisted(() => new Map<string, () => void>());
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
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
const nothing = () => null;
vi.mock("../ahead/open-month", () => ({ aheadOrigin: { set() {} } }));
vi.mock("../objects/Pocket", () => ({
  Pocket: (p: { slips: ReactNode; pages: { content: ReactNode }[] }) => (
    <>
      {p.slips}
      {p.pages[0]?.content}
    </>
  ),
}));
vi.mock("../objects/SpendingBar", () => ({ SourceBar: nothing }));
vi.mock("../objects/PocketFigure", async () => {
  const { Text } = await import("react-native");
  return {
    PocketFigure: (p: { cents: number }) => <Text>{`figure ${p.cents}`}</Text>,
  };
});
vi.mock("./PlanSplit", () => ({ PlanSplit: nothing, limitWords: () => "" }));
vi.mock("../system/Button", () => ({ Button: nothing }));
vi.mock("../system/FormSheet", () => ({ FormSheet: nothing }));
vi.mock("../system/haptics", () => ({ haptic() {} }));
vi.mock("../system/Icon", () => ({ Icon: nothing }));
vi.mock("../system/OverflowMenu", () => ({ OverflowMenu: nothing }));
vi.mock("../system/RingPressable", () => ({ RingPressable: nothing }));
vi.mock("./board-data", () => ({
  euros: (cents: number) => String(cents),
  monthLabel: (m: string) => m,
}));
/** A bar, by its name: what a tap on it does, and its amount as drawn. */
vi.mock("./PlanBar", async () => {
  const { Text } = await import("react-native");
  return {
    PlanBar: (p: { name: string; amount: string; onPress: () => void }) => {
      bars.set(p.name, p.onPress);
      return <Text>{`${p.name} ${p.amount}`}</Text>;
    },
  };
});

const { Board } = await import("./PlanBoard");
const { PLAN_COPY } = await import("./copy");

const DEC = "2026-12" as MonthKey;
const whole = planBoard(
  monthInputFor(stateFromWorld(W), DEC),
  "2026-12-10" as IsoDate,
);
/** The bills alone, with one group's rows as asked. */
function bills(change: (cluster: PlanCluster) => PlanCluster): PlanBoard {
  return {
    ...whole,
    changes: [],
    sections: whole.sections
      .filter((s) => s.kind === "bill")
      .map((s) => ({
        ...s,
        clusters: s.clusters.slice(0, 1).map(change),
      })),
  };
}
const asIs = bills((c) => c);
const folded = bills((c) => ({ ...c, foldable: true }));
const fewer = bills((c) => ({ ...c, rows: c.rows.slice(0, 1) }));
const GROUP = "Logement";

const shown = (
  board: PlanBoard,
  own = false,
  save: { id: string; saves: number } | null = null,
) => (
  <Board
    board={board}
    month={DEC}
    current={DEC}
    groups={[]}
    lines={[]}
    saved={save && { id: save.id }}
    saves={save?.saves ?? 0}
    own={own}
    scroll={{ current: null }}
    choose={() => {}}
    add={() => {}}
    menu={() => []}
  />
);
const tap = (name: string) => live(() => bars.get(name)?.());
/** Every view that waits for its height is laid out. */
const layOutAll = (height: number) =>
  live(() => {
    for (const { type, props } of [...drawn])
      if (type === "View" && typeof props.onLayout === "function")
        (props.onLayout as (e: unknown) => void)({
          nativeEvent: { layout: { x: 0, y: 0, width: 320, height } },
        });
  });
const HEIGHT = motion.standard.spatialDefault.stiffness;
/** The heights that travelled: a spring or a timing to 0 or to `height`. */
const heights = () =>
  moves.filter((m) => m.how === "spring" && m.config.stiffness === HEIGHT);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("requestAnimationFrame", (run: () => void) =>
    setTimeout(run, 16),
  );
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
  bars.clear();
  reset();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("a tap opens a group on the height spring, and closes it the same way", async () => {
  const root = await mount(shown(folded));
  await layOutAll(48);
  expect(heights()).toEqual([]);
  drawn.length = 0;
  await tap(GROUP);
  await layOutAll(100);
  expect(heights().map((m) => m.to)).toEqual([100]);
  moves.length = 0;
  await tap(GROUP);
  expect(heights().map((m) => m.to)).toEqual([0]);
  // The lines stay until they have closed.
  drawn.length = 0;
  await live(() => vi.advanceTimersByTime(1000));
  await root.unmount();
});

it("_Trop juste_ comes up and goes down on the person's own save, fades on a sync's", async () => {
  const tight = { ...asIs, short: { month: DEC, margin: -5000 } } as PlanBoard;
  const plenty = { ...asIs, short: null } as PlanBoard;
  const { slipFall, slipLift } = motion.budget;
  const timed = () =>
    moves.filter((m) => m.how === "timing").map((m) => m.config.duration);
  for (const own of [true, false]) {
    reset();
    const root = await mount(shown(plenty));
    await layOutAll(48);
    moves.length = 0;
    await root.rerender(shown(tight, own));
    await layOutAll(60);
    expect(shownTexts()).toContain(PLAN_COPY.tooTightNow);
    expect(timed().includes(slipLift)).toBe(own);
    moves.length = 0;
    await root.rerender(shown(plenty, own));
    expect(timed().includes(slipFall)).toBe(own);
    expect(leavingTexts()).toContain(PLAN_COPY.tooTightNow);
    await live(() => vi.advanceTimersByTime(1000));
    await root.unmount();
  }
});

it("no part of the board carries a layout animation of its own", async () => {
  const root = await mount(shown(folded));
  await root.rerender(shown(asIs));
  for (const { props } of drawn) {
    expect(props.layout).toBeUndefined();
    expect(props.entering).toBeUndefined();
  }
  await root.unmount();
});

it("a line a sync takes only fades; the person's own fades, then closes", async () => {
  for (const own of [false, true]) {
    reset();
    const root = await mount(shown(asIs));
    await layOutAll(48);
    moves.length = 0;
    await root.rerender(shown(fewer, own));
    const out = played().filter(([, to]) => to === 0);
    expect(out).toEqual(
      own
        ? [
            ["timing", 0],
            ["timing", 0, motion.web.exit.duration / 2],
          ]
        : [["spring", 0]],
    );
    await live(() => vi.advanceTimersByTime(1000));
    await root.unmount();
  }
});

it("a sync that folds a group moves nothing: the old rows fade over the header", async () => {
  const root = await mount(shown(asIs));
  await layOutAll(48);
  moves.length = 0;
  await root.rerender(shown(folded));
  expect(heights()).toEqual([]);
  // The old rows, over the new header; nothing is timed after them.
  expect(played().filter(([how]) => how !== "set")).toEqual([
    ["spring", 0],
    ["spring", 1],
  ]);
  await live(() => vi.advanceTimersByTime(1000));
  await root.unmount();
});

it("the margin counts for a save made here, and fades for anything else", async () => {
  const short = {
    ...asIs,
    pocket: { ...asIs.pocket, margin: asIs.pocket.margin - 5000 },
  };
  const root = await mount(shown(asIs));
  moves.length = 0;
  await root.rerender(shown(short));
  expect(played()).toEqual([
    ["spring", 0],
    ["spring", 1],
  ]);
  await live(() => vi.advanceTimersByTime(1000));
  moves.length = 0;
  await root.rerender(shown(asIs, true, { id: "none", saves: 1 }));
  expect(played()).toEqual([]);
  await root.unmount();
});

it("the discovery slip has the mouth only while no month is too tight", async () => {
  const tight = { ...asIs, short: { month: DEC, margin: -5000 } } as PlanBoard;
  const plenty = { ...asIs, short: null } as PlanBoard;
  const place = vi.fn(() => null);
  const Slip = place;
  const board = (b: PlanBoard) =>
    cloneElement(shown(b), { discovery: () => <Slip /> });
  const busy = await mount(board(tight));
  expect(place).not.toHaveBeenCalled();
  await busy.unmount();
  const free = await mount(board(plenty));
  expect(place).toHaveBeenCalled();
  await free.unmount();
});
