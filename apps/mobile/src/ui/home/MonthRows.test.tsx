// The month's rows on Home: their order, and a line in another month than the
// one shown.
import { HOME_COPY } from "@pocket/shared";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";
import type { HomeUpcomingRow } from "./home-model";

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
vi.mock("../pocket/LineBar", () => ({ LineBar: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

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
} as unknown as HomeUpcomingRow;

afterEach(() => {
  device.fontScale = 1;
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
