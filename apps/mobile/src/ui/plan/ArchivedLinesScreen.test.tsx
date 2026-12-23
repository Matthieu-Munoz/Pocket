// _Lignes archivées_ (plan.md § Archive and delete; Phase 6 plan, Task MS2).
import type { Group, Id, Line, MonthKey } from "@pocket/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";
import { archivedLineItems, endedLineItems } from "./archived-lines";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("./pocket-store", () => ({
  localApi: {},
  usePocketData: () => ({ data: null }),
}));
vi.mock("./useOnline", () => ({
  useOnline: () => true,
  writeErrorMessage: () => "",
}));
vi.mock("../system/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => children,
  ScreenScrollView: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../pocket/GroupAvatar", async () => {
  const { View } = await import("@/test/native-host");
  return {
    GroupAvatar: (p: { group: { icon: string } }) => (
      <View testID={`avatar-${p.group.icon}`} />
    ),
  };
});
vi.mock("../system/ConfirmDialog", () => ({ ConfirmDialog: () => null }));
vi.mock("../system/Pressable", async () => {
  const { Pressable } = await import("@/test/native-host");
  return { Pressable };
});
vi.mock("../system/OverflowMenu", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    OverflowMenu: (p: { groups: { label: string }[][] }) => (
      <View testID="menu">
        {p.groups.flat().map((i) => (
          <Text key={i.label}>{i.label}</Text>
        ))}
      </View>
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: (p: {
      label: string;
      accessibilityLabel?: string;
      loading?: boolean;
      onPress: () => void;
    }) => (
      <Pressable
        testID="button"
        accessibilityLabel={p.accessibilityLabel}
        loading={p.loading}
        onPress={p.onPress}
      >
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../pocket/EmptyState", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    EmptyState: (p: { variant: string; title: string }) => (
      <View testID={`empty-${p.variant}`}>
        <Text>{p.title}</Text>
      </View>
    ),
  };
});

const { ArchivedLinesList } = await import("./ArchivedLinesScreen");

const ARCHIVED = "2026-11-20T10:00:00.000Z";
const groups = [
  {
    id: "g1",
    name: "Sorties",
    icon: "celebration",
    color: "lilas",
    archivedAt: null,
  },
] as unknown as Group[];
const lines = [
  { id: "l1", name: "Cinéma", groupId: "g1", archivedAt: ARCHIVED },
  { id: "l2", name: "Restaurants", groupId: "g1", archivedAt: null },
] as unknown as Line[];

describe("ArchivedLinesList", () => {
  it("says _Aucune ligne archivée._ with none", () => {
    const tree = render(
      <ArchivedLinesList items={[]} busy={null} onUnarchive={() => {}} />,
    );
    expect(tree.text("Aucune ligne archivée.")).toBeTruthy();
    expect(tree.nodes.some((n) => n.props.testID === "empty-section")).toBe(
      true,
    );
  });

  it("lists each archived line muted, with its group, _Archivée_ and _Désarchiver_", () => {
    const tree = render(
      <ArchivedLinesList
        items={archivedLineItems(lines, groups)}
        busy={"l1" as Id}
        onUnarchive={() => {}}
      />,
    );
    const name = tree.text("Cinéma");
    expect(name.style.color).toBe(tree.text("Archivée").style.color);
    expect(tree.nodes.some((n) => n.text === "Restaurants")).toBe(false);
    expect(
      tree.nodes.some((n) => n.props.testID === "avatar-celebration"),
    ).toBe(true);
    // The name, the meta and the avatar read as one: _Cinéma, archivée._
    const main = tree.parentOf(tree.parentOf(name));
    expect(main.props).toMatchObject({
      accessible: true,
      accessibilityLabel: "Cinéma, archivée.",
    });
    const button = tree.nodes.find((n) => n.props.testID === "button");
    expect(button?.props).toMatchObject({
      accessibilityLabel: "Désarchiver Cinéma",
      loading: true,
    });
    expect(tree.text("Désarchiver")).toBeTruthy();
  });

  it("the row opens its menu, said as the row was (PL-64)", () => {
    const tree = render(
      <ArchivedLinesList
        items={archivedLineItems(lines, groups)}
        busy={null}
        onUnarchive={() => {}}
        menuFor={() => [
          { label: "Voir les opérations", onPress: () => {} },
          { label: "Supprimer", danger: true, onPress: () => {} },
        ]}
      />,
    );
    const row = tree.parentOf(tree.parentOf(tree.text("Cinéma")));
    expect(row.props).toMatchObject({
      accessibilityRole: "button",
      accessibilityLabel: "Cinéma, archivée.",
      onPress: expect.any(Function),
    });
    expect(tree.text("Voir les opérations")).toBeTruthy();
    expect(tree.text("Supprimer")).toBeTruthy();
  });

  it("then the lines that ended, which open, and the archived groups (PL-16, PL-61)", () => {
    const onOpen = vi.fn();
    const onUnarchiveGroup = vi.fn();
    const ended = lines[1] as Line;
    const tree = render(
      <ArchivedLinesList
        items={[]}
        ended={endedLineItems(
          [{ line: ended, last: "2026-06" as MonthKey }],
          groups,
          "2026-12" as MonthKey,
        )}
        archivedGroups={groups}
        busy={null}
        onUnarchive={() => {}}
        onUnarchiveGroup={onUnarchiveGroup}
        onOpen={onOpen}
      />,
    );
    const row = tree.parentOf(tree.parentOf(tree.text("Restaurants")));
    expect(tree.text("Terminé en juin")).toBeTruthy();
    (row.props.onPress as () => void)();
    expect(onOpen).toHaveBeenCalledWith(ended);
    expect(tree.text("Groupes archivés")).toBeTruthy();
    const button = tree.nodes.find(
      (n) => n.props.accessibilityLabel === "Désarchiver Sorties",
    );
    if (!button) throw new Error("no Désarchiver Sorties");
    (button.props.onPress as () => void)();
    expect(onUnarchiveGroup).toHaveBeenCalledWith(groups[0]);
  });
});
