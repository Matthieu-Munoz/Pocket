// Accueil's header (bars spec § Header, Accueil; audit M5): the hero's figure
// keeps the screen's one highlighter, so the month's name goes without.
import type { IsoDate, MonthKey, MonthStartRule } from "@pocket/shared";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, render, Text } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    useAnimatedReaction: () => {},
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("react-native-worklets", () => ({ scheduleOnRN: () => {} }));
const relay = vi.hoisted(() => ({ view: null as { text: string } | null }));
vi.mock("../sync/useRelayRangeSync", () => ({
  useRelayRangeSync: () => ({ view: relay.view, sheet: null, open: null }),
}));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/Screen", () => ({ useScreenScrollY: () => null }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./MonthCapsule", async () => {
  const { Text } = await import("@/test/native-host");
  return { MonthCapsule: () => <Text>capsule</Text> };
});
vi.mock("./MonthListSheet", () => ({ MonthListSheet: () => null }));
/** What the heading is asked to draw. */
const marks = vi.hoisted(() => ({ seen: [] as string[] }));
vi.mock("./MonthHeading", () => ({
  MonthHeading: ({ mark }: { mark: string }) => {
    marks.seen.push(mark);
    return null;
  },
  RangeLine: (p: { range: string | null; sync: { text: string } | null }) => (
    <Text>{[p.range, p.sync?.text].filter(Boolean).join(" · ")}</Text>
  ),
}));

const { HomeHeader, MonthStripHeader } = await import("./Headers");

const FIFTH = [
  { fromMonth: "2026-01" as MonthKey, startDay: 5 },
] as unknown as MonthStartRule[];
const model = (month: string, closed: string[] = []) => ({
  month: month as MonthKey,
  today: "2026-12-10" as IsoDate,
  rules: FIFTH,
  bounds: {
    first: "2026-11" as MonthKey,
    current: "2026-12" as MonthKey,
    last: "2027-12" as MonthKey,
  },
  closed: new Set(closed as MonthKey[]),
  onChange: () => {},
});
const markOf = (node: ReactNode) => {
  marks.seen = [];
  render(node);
  return marks.seen.at(-1);
};

describe("the month's name", () => {
  it("has no highlighter on Accueil, where the hero has it", () => {
    expect(markOf(<HomeHeader model={model("2026-12")} />)).toBe("none");
  });

  it("keeps its other marks there", () => {
    expect(markOf(<HomeHeader model={model("2026-11", ["2026-11"])} />)).toBe(
      "closed",
    );
    expect(markOf(<HomeHeader model={model("2027-01")} />)).toBe("pencil");
  });

  it("keeps the highlighter on Activité's and Plan's strip", () => {
    expect(
      markOf(<MonthStripHeader title="Activité" model={model("2026-12")} />),
    ).toBe("highlight");
  });
});

// At 200 % _hors ligne · 3 en attente_ is wider than the room beside the
// capsule: it ran up against the chevrons, and wrapped at 360 dp (G-34).
describe("the sync line at large text on Accueil", () => {
  const RANGE = "5 déc. → 4 janv.";
  const WAITING = "hors ligne · 3 en attente";
  afterEach(() => {
    relay.view = null;
    device.fontScale = 1;
  });
  const header = (fontScale: number) => {
    device.fontScale = fontScale;
    relay.view = { text: WAITING };
    return render(<HomeHeader model={model("2026-12")} />);
  };

  it("has the header's whole width, under the chevrons", () => {
    const at = header(2);
    const capsule = at.text("capsule");
    expect(at.commonParent(at.text(RANGE), capsule).style.flexDirection).toBe(
      "row",
    );
    expect(
      at.commonParent(at.text(WAITING), capsule).style.flexDirection,
    ).not.toBe("row");
  });

  it("stays beside them while the range and it share a line", () => {
    const at = header(1.2);
    expect(
      at.commonParent(at.text(`${RANGE} · ${WAITING}`), at.text("capsule"))
        .style.flexDirection,
    ).toBe("row");
  });
});
