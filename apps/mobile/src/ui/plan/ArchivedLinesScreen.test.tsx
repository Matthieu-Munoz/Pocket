// _Lignes archivées_ (plan.md § Archive and delete; Phase 6 plan, Task MS2).
import type { Group, Id, Line, MonthKey } from "@pocket/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";
import { archivedLineItems, endedLineItems } from "./archived-lines";
import { PLAN_MENU_COPY } from "./plan-menu-copy";

/** The store the screen reads, what it wrote and what it said. */
const fake = vi.hoisted(() => ({
  data: null as unknown,
  wrote: [] as string[],
  said: [] as { message: string; action?: unknown }[],
  menus: [] as { label: string; onPress: () => void }[][][],
  felt: [] as string[],
  fails: false,
  confirm: null as null | (() => void),
}));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("./pocket-store", () => ({
  localApi: {
    linesUnarchive: async () => {
      if (fake.fails) throw new Error("no");
      fake.wrote.push("unarchive");
    },
    linesDelete: async () => void fake.wrote.push("delete"),
  },
  usePocketData: () => ({ data: fake.data }),
}));
vi.mock("./useOnline", () => ({
  useOnline: () => true,
  writeErrorMessage: () => "",
}));
vi.mock("../system/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => children,
  ScreenScrollView: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({
    show: (m: { message: string; action?: unknown }) => fake.said.push(m),
  }),
}));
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
vi.mock("../system/ConfirmDialog", () => ({
  ConfirmDialog: (p: { onConfirm: () => void }) => {
    fake.confirm = p.onConfirm;
    return null;
  },
}));
vi.mock("../system/haptics", () => ({
  haptic: (kind: string) => fake.felt.push(kind),
}));
vi.mock("../system/Pressable", async () => {
  const { Pressable } = await import("@/test/native-host");
  return { Pressable };
});
vi.mock("../system/OverflowMenu", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    OverflowMenu: (p: {
      groups: { label: string; onPress: () => void }[][];
    }) => {
      fake.menus.push(p.groups);
      return (
        <View testID="menu">
          {p.groups.flat().map((i) => (
            <Text key={i.label}>{i.label}</Text>
          ))}
        </View>
      );
    },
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

const { ArchivedLinesList, ArchivedLinesScreen } = await import(
  "./ArchivedLinesScreen"
);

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

describe("ArchivedLinesScreen's writes: none offers an Annuler that would date the archive today", () => {
  const open = () => {
    fake.wrote.length = fake.said.length = fake.menus.length = 0;
    fake.felt.length = 0;
    fake.fails = false;
    fake.data = {
      lines: [lines[0]],
      groups,
      rules: [],
      accounts: [],
      transactions: [],
      overrides: [],
    };
    return render(<ArchivedLinesScreen />);
  };
  const settle = () => new Promise((done) => setTimeout(done, 0));

  it("_Désarchiver_ says it, without Annuler", async () => {
    const button = open().nodes.find(
      (n) => n.props.accessibilityLabel === "Désarchiver Cinéma",
    );
    if (!button) throw new Error("no Désarchiver Cinéma");
    (button.props.onPress as () => void)();
    await settle();
    expect(fake.wrote).toEqual(["unarchive"]);
    expect(fake.said).toEqual([{ message: "Ligne désarchivée" }]);
    expect(fake.felt).toEqual([]);
  });

  it("a refused _Désarchiver_ rejects, once", async () => {
    const button = open().nodes.find(
      (n) => n.props.accessibilityLabel === "Désarchiver Cinéma",
    );
    if (!button) throw new Error("no Désarchiver Cinéma");
    fake.fails = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    (button.props.onPress as () => void)();
    await settle();
    expect(fake.felt).toEqual(["reject"]);
    log.mockRestore();
  });

  it("_Supprimer_ confirmed in its dialog is felt once it is done", async () => {
    open();
    const { mount, live } = await import("@/test/live-render");
    const root = await mount(<ArchivedLinesScreen />);
    await live(() =>
      fake.menus
        .at(-1)
        ?.flat()
        .find((i) => i.label === "Supprimer")
        ?.onPress(),
    );
    expect(fake.felt).toEqual([]);
    await live(() => fake.confirm?.());
    await live(settle);
    expect(fake.wrote).toEqual(["delete"]);
    expect(fake.felt).toEqual(["confirm"]);
    await root.unmount();
  });

  it("says nothing of an empty list before the data is there", () => {
    open();
    fake.data = null;
    const tree = render(<ArchivedLinesScreen />);
    expect(tree.nodes.some((n) => n.props.testID === "empty-section")).toBe(
      false,
    );
  });

  it("_Supprimer_ asks, with no operation on the line too", async () => {
    open();
    const remove = fake.menus.flat(2).find((i) => i.label === "Supprimer");
    if (!remove) throw new Error("no Supprimer");
    remove.onPress();
    await settle();
    expect(fake.wrote).toEqual([]);
    expect(fake.said).toEqual([]);
  });

  it("the question's body counts the operations, and is left out with none", () => {
    expect(PLAN_MENU_COPY.deleteArchived(0)).toBeUndefined();
    expect(PLAN_MENU_COPY.deleteArchived(2)).toBe(
      "Ses 2 opérations passeront hors plan.",
    );
  });
});
