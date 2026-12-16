// Home's _Hors plan_ row (pocket-components § Line row, Unplanned variant):
// the same dashed avatar Activity draws for an operation with no line, with
// `more_horiz` (the row totals many operations, so no one's emoji), one
// focus stop speaking its sentence.
import { HOME_COPY } from "@pocket/shared";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-svg", () => {
  const Nothing = () => null;
  return { default: Nothing, Circle: Nothing };
});
vi.mock("../activity/ActivityAvatar", async () => {
  const { View } = await import("@/test/native-host");
  return {
    ActivityAvatar: ({ avatar }: { avatar: unknown }) => (
      <View testID="avatar" avatar={avatar} />
    ),
  };
});
vi.mock("../plan/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: ({ label, ...props }: { label: string }) => (
      <Pressable {...props}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../pocket/EmptyState", async () => {
  const { Text } = await import("@/test/native-host");
  return { EmptyState: ({ title }: { title: string }) => <Text>{title}</Text> };
});
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("./LineBar", () => ({ LineBar: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { UnplannedRow, UpcomingRow } = await import("./HomeRows");
const { MonthRows } = await import("./MonthRows");

const upcoming = {
  line: { id: "l", name: "Électricité" },
  group: null,
  potNote: null,
  spoken: "Électricité, 68 euros prévus, à valider aujourd’hui.",
  item: { lineId: "l", month: "2026-12" },
  view: {
    name: "Électricité",
    ring: "dashed",
    metaStart: "À valider",
    metaEnd: ", aujourd’hui",
    icon: "schedule",
    amount: "68 €",
    validate: true,
    validateLabel: "Valider",
    validateSpoken: "Valider Électricité",
  },
} as unknown as Parameters<typeof UpcomingRow>[0]["row"];

afterEach(() => {
  device.fontScale = 1;
});

describe("UpcomingRow's _Valider_ (audit M2)", () => {
  const row = () =>
    render(
      (
        <UpcomingRow
          row={upcoming}
          onPress={() => {}}
          onLongPress={() => {}}
          onValidate={() => {}}
        />
      ) as ReactNode,
    );
  const slot = (tree: ReturnType<typeof render>) => {
    const node = tree.nodes.find((n) => n.props.testID === "upcoming-validate");
    if (!node) throw new Error("no _Valider_");
    return node;
  };

  it("ends the meta line: the row keeps the others' height", () => {
    const tree = row();
    const pressable = tree.nodes.find(
      (n) => n.props.accessibilityLabel === upcoming.spoken,
    );
    expect(pressable?.style.minHeight).toBe(72);
    const line = tree.parentOf(slot(tree));
    expect(line.style.flexDirection).toBe("row");
    expect(
      tree.commonParent(tree.text("À valider"), tree.text("Valider")).id,
    ).toBe(line.id);
    // 48dp less what reaches over the lines around: the 20dp meta line's.
    const { marginTop, marginBottom } = slot(tree).style as {
      marginTop: number;
      marginBottom: number;
    };
    expect(48 + marginTop + marginBottom).toBeLessThanOrEqual(22);
    // Inside the row (its 12dp padding): Android loses a touch outside it.
    expect(-marginBottom).toBeLessThanOrEqual(12);
  });

  it("from 130 % text it takes its own line", () => {
    device.fontScale = 2;
    const tree = row();
    expect(slot(tree).style.marginTop).toBeUndefined();
    expect(tree.parentOf(slot(tree)).style.flexDirection).toBeUndefined();
  });
});

describe("the month's rows (audit M3)", () => {
  const model = {
    kind: "current",
    noLines: true,
    lines: [],
    showUpcoming: true,
    nothingDue: false,
    upcoming: [upcoming],
    unplanned: {
      label: "Hors plan",
      amount: "42,50 €",
      meta: "3 dépenses",
      spoken: "Hors plan, 42 euros 50, 3 dépenses.",
      visible: true,
    },
  } as unknown as Parameters<typeof MonthRows>[0]["model"];

  it("_Hors plan_ closes _Dépenses au fil du mois_, before _À venir ce mois-ci_", () => {
    const noop = () => {};
    const tree = render(
      (
        <MonthRows
          model={model}
          onLine={noop}
          onMoveLine={noop}
          onUpcoming={noop}
          onUpcomingMenu={noop}
          onValidate={noop}
          onUnplanned={noop}
        />
      ) as ReactNode,
    );
    expect(tree.text(HOME_COPY.upcomingNote)).toBeDefined();
    const order = tree.nodes
      .map((n) => n.text)
      .filter((t) =>
        [
          "Dépenses au fil du mois",
          "Hors plan",
          "À venir ce mois-ci",
          "Électricité",
        ].includes(t),
      );
    expect(order).toEqual([
      "Dépenses au fil du mois",
      "Hors plan",
      "À venir ce mois-ci",
      "Électricité",
    ]);
  });
});

describe("a line in another month than the one shown (owner round 3, §4)", () => {
  const row = {
    line: { id: "courses", name: "Courses" },
    group: null,
    month: "2027-01",
    view: {
      name: "Courses",
      trailing: { text: "20,00 €", kind: "real" },
      plan: "sur 35 €",
      rollover: false,
      weekLabel: "Cette semaine",
      monthLabel: "janvier",
      monthLine: null,
      carriedNote: null,
      sentence: null,
      overTag: null,
      bar: null,
      move: null,
      spoken: "Courses, janvier, cette semaine…",
    },
  };
  const opened: unknown[][] = [];
  const noop = () => {};
  const tree = () =>
    render(
      (
        <MonthRows
          model={
            {
              noLines: false,
              lines: [row],
              showUpcoming: false,
              nothingDue: false,
              upcoming: [],
              unplanned: { visible: false },
            } as unknown as Parameters<typeof MonthRows>[0]["model"]
          }
          onLine={(...args) => opened.push(args)}
          onMoveLine={noop}
          onUpcoming={noop}
          onUpcomingMenu={noop}
          onValidate={noop}
          onUnplanned={noop}
        />
      ) as ReactNode,
    );

  it("the meta says janvier, uncut at 200 %; the tap opens janvier", () => {
    device.fontScale = 2;
    const shown = tree();
    const meta = shown.text("Cette semaine · janvier");
    expect(meta.props.numberOfLines).toBeUndefined();
    const pressable = shown.nodes.find(
      (n) => n.props.accessibilityLabel === row.view.spoken,
    );
    if (!pressable) throw new Error("no row");
    (pressable.props.onPress as () => void)();
    expect(opened).toEqual([["courses", "2027-01"]]);
  });
});

describe("UnplannedRow", () => {
  it("draws Activity's dashed avatar, the label, the total and the count", () => {
    const tree = render(
      <UnplannedRow
        view={{
          label: "Hors plan",
          amount: "42,50 €",
          meta: "3 dépenses",
          spoken: "Hors plan, 42 euros 50, 3 dépenses.",
          visible: true,
        }}
        onPress={() => {}}
      />,
    );
    const avatar = tree.nodes.find((n) => n.props.testID === "avatar");
    expect(avatar?.props.avatar).toEqual({ kind: "unplanned", emoji: null });
    expect(tree.text("Hors plan")).toBeDefined();
    expect(tree.text("42,50 €")).toBeDefined();
    expect(tree.text("3 dépenses")).toBeDefined();
    const row = tree.nodes.find((n) => n.props.accessibilityRole === "button");
    expect(row?.props.accessibilityLabel).toBe(
      "Hors plan, 42 euros 50, 3 dépenses.",
    );
  });
});
