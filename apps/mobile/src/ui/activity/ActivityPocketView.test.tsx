// Activité's pocket (audit AT-10, AS-10c): its figure is the pockets' one
// `PocketFigure`, and the page keeps a height (so the pocket doesn't jump
// between its pages) only with two pages or a bar: history and after-close,
// one page and no bar, have no empty blue band.
import type { ActivityPocket } from "@pocket/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";
import { changeDiscovery, readDiscovery } from "../discover/device-record";

const seen = vi.hoisted(() => ({ figures: [] as { cents: number }[] }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../objects/tone", () => ({
  usePocketInk: () => ({ content: "ink", pencil: "pencil" }),
}));
vi.mock("../objects/Pocket", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Pocket: (p: { pages: { key: string; content: ReactNode }[] }) => (
      <>
        {p.pages.map((page) => (
          <View key={page.key}>{page.content}</View>
        ))}
      </>
    ),
  };
});
vi.mock("../objects/PocketFigure", () => ({
  PocketFigure: (p: { cents: number }) => {
    seen.figures.push(p);
    return null;
  },
}));
vi.mock("../system/useReducedMotion", () => ({ useReducedMotion: () => true }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/RingPressable", async () => ({
  RingPressable: (await import("@/test/native-host")).Pressable,
}));

const { ActivityPocketView } = await import("./ActivityPocketView");

const board = (over: Partial<ActivityPocket>): ActivityPocket =>
  ({
    rows: [],
    total: 29_470,
    label: "Dépensé au fil du mois",
    hint: null,
    segments: [],
    bills: [],
    flows: [],
    duplicates: [],
    closedAt: null,
    ...over,
  }) as unknown as ActivityPocket;
const segment = {
  key: "l1" as never,
  name: "Courses",
  amount: 29_470,
  group: null,
  icon: "more_horiz",
  share: 1,
};
const pageOf = (b: ActivityPocket, search?: string) => {
  const tree = render(
    <ActivityPocketView
      board={b}
      month="current"
      filter={null}
      onFilter={() => {}}
      search={search}
      ctx={{} as never}
    />,
  );
  const page = tree.nodes.find((n) => n.props.testID === "activity-page");
  if (!page) throw new Error("no page");
  return page;
};

describe("ActivityPocketView", () => {
  it("draws its figure with PocketFigure", () => {
    seen.figures = [];
    pageOf(board({}));
    expect(seen.figures.at(-1)?.cents).toBe(29_470);
  });

  it("keeps a page height with a bar", () => {
    expect(
      pageOf(board({ segments: [segment] })).style.minHeight,
    ).toBeGreaterThan(0);
  });

  it("keeps a page height with two pages", () => {
    const flows = [{ key: "income", name: "Revenus", amount: 258_000 }];
    expect(pageOf(board({ flows } as never)).style.minHeight).toBeGreaterThan(
      0,
    );
  });

  it("has no height of its own with one page and no bar (history, after-close)", () => {
    expect(pageOf(board({}), "").style.minHeight).toBeUndefined();
  });

  it("keeps a weekly line's week in the line's state (activity.md § Filtered by a line)", () => {
    const week = {
      label: "Cette semaine",
      text: "22,00 € sur 35 €",
      spent: "22,00 €",
      planned: "35 €",
      bar: { spent: 2200, planned: 3500, carried: 0 },
    };
    const tree = render(
      <ActivityPocketView
        board={board({ label: "Courses", hint: "il reste 90,70 €" })}
        month="current"
        filter={"l1" as never}
        onFilter={() => {}}
        week={week}
        ctx={{} as never}
      />,
    );
    const line = tree.nodes.find((n) => n.props.testID === "activity-week");
    expect(line?.text).toContain("Cette semaine");
    const said = tree.nodes.find((n) =>
      String(n.props.accessibilityLabel ?? "").includes("Cette semaine"),
    );
    expect(String(said?.props.accessibilityLabel)).toMatch(
      /Cette semaine\u00a0: 22 euros sur 35 euros$/,
    );
  });

  it("draws no week without a line in focus", () => {
    const tree = render(
      <ActivityPocketView
        board={board({})}
        month="current"
        filter={null}
        onFilter={() => {}}
        week={null}
        ctx={{} as never}
      />,
    );
    expect(
      tree.nodes.find((n) => n.props.testID === "activity-week"),
    ).toBeUndefined();
  });

  it("keeps 14dp under its last row, with a bar or not (D16.2)", () => {
    expect(pageOf(board({ segments: [segment] })).style.paddingBottom).toBe(14);
    expect(pageOf(board({}), "").style.paddingBottom).toBe(14);
  });

  it("closes the bar on Hors plan, the lock's outlined tile (D16.1, FA-01, FA-02)", () => {
    const line = (key: string, share: number) => ({
      ...segment,
      key: key as never,
      name: key,
      share,
      group: { id: key, color: "abricot", icon: "local_bar" } as never,
      icon: "local_bar",
    });
    const tree = render(
      <ActivityPocketView
        board={board({
          segments: [
            line("Sorties", 0.6),
            { ...segment, key: "unplanned" as never, share: 0.3 },
            line("Animaux", 0.1),
          ],
        })}
        month="current"
        filter={null}
        onFilter={() => {}}
        ctx={{} as never}
      />,
    );
    const parts = tree.nodes.filter(
      (n) => n.props.accessibilityRole === "button",
    );
    expect(parts.map((n) => n.props.accessibilityLabel)).toEqual([
      expect.stringContaining("Sorties"),
      expect.stringContaining("Animaux"),
      expect.stringContaining("Courses"),
    ]);
    const rest = tree.nodes.find((n) => n.props.testID === "activity-bar-rest");
    expect(rest?.style).toMatchObject({
      borderWidth: 1.5,
      borderTopLeftRadius: 2,
      borderTopRightRadius: 8,
      right: 0,
    });
    expect(rest?.style.transform).toBeUndefined();
  });

  it("paints a line's part in the row tiles' tone (FA-21)", async () => {
    const { themeFor } = await import("../theme-map");
    const tree = render(
      <ActivityPocketView
        board={board({
          segments: [
            {
              ...segment,
              group: { id: "g", color: "abricot", icon: "local_bar" } as never,
            },
          ],
        })}
        month="current"
        filter={null}
        onFilter={() => {}}
        ctx={{} as never}
      />,
    );
    const fill = themeFor("light").group("abricot").fill;
    expect(
      tree.nodes.some(
        (n) => n.style.backgroundColor === fill && n.style.transform,
      ),
    ).toBe(true);
  });
});

describe("the discovery slip", () => {
  const view = (over: object = {}) =>
    render(
      <ActivityPocketView
        board={board({ segments: [segment] })}
        month="current"
        filter={null}
        onFilter={() => {}}
        ctx={{ today: "2026-12-10" } as never}
        {...over}
      />,
    );
  const colour = (tree: ReturnType<typeof view>) => {
    const part = tree.nodes.find((n) =>
      String(n.props.accessibilityLabel ?? "").startsWith("Courses"),
    );
    if (!part) throw new Error("no part");
    (part.props.onPress as () => void)();
  };

  it("knows a colour was touched, not that one was let go of", () => {
    changeDiscovery((r) => ({ ...r, tried: [] }));
    colour(view({ filter: segment.key }));
    expect(readDiscovery().tried).toEqual([]);
    colour(view());
    expect(readDiscovery().tried).toEqual(["colour"]);
  });
});
