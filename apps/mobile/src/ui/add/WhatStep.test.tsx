// Screen 2, _C’était quoi ?_ (add.md § Screen 2, § Virement, § Edit mode):
// the search (not focused on arrival, its action key picks the first row),
// one TalkBack node per row, the long-press only on a row with a name,
// _Ligne…_ on _Créer « … »_, ← and the amount back to screen 1.
import type { Group, Id } from "@pocket/shared";
import { corner, size } from "@pocket/tokens";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  device,
  type HostNode,
  render,
  type Tree,
  View,
} from "@/test/native-host";
import type { WhatRow } from "./what-rows";

/** The room under the rows at each render (the list's bottom padding). */
const rooms = vi.hoisted(() => [] as unknown[]);
vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return {
    ...reactNative,
    ScrollView: (p: {
      contentContainerStyle?: { paddingBottom: number };
      children?: ReactNode;
    }) => {
      rooms.push(p.contentContainerStyle?.paddingBottom);
      return <reactNative.ScrollView {...p} />;
    },
  };
});
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
}));
vi.mock("react-native-svg", async () => {
  const { View } = await import("@/test/native-host");
  const part =
    (svg: string) =>
    ({ children, ...props }: { children?: ReactNode }) => (
      <View {...props} svg={svg}>
        {children}
      </View>
    );
  return {
    default: part("Svg"),
    Defs: part("Defs"),
    Pattern: part("Pattern"),
    Rect: part("Rect"),
  };
});
vi.mock("../activity/ActivityAvatar", async () => {
  const { View } = await import("@/test/native-host");
  return {
    ActivityAvatar: ({ avatar }: { avatar: unknown }) => (
      <View testID="avatar" avatar={avatar} />
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: (p: { label: string; onPress: () => void; testID?: string }) => (
      <Pressable testID={p.testID} onPress={p.onPress} button={p.label}>
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../system/IconButton", async () => {
  const { Pressable } = await import("@/test/native-host");
  return {
    IconButton: (p: { label: string; onPress: () => void }) => (
      <Pressable accessibilityLabel={p.label} onPress={p.onPress} />
    ),
  };
});
vi.mock("../system/SearchField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    SearchField: (p: Record<string, unknown>) => (
      <View {...p} testID="search" />
    ),
  };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
/** The pressables as last drawn, by their test id (a live root has no tree). */
const presses = new Map<string, Record<string, unknown>>();
vi.mock("../system/Pressable", async (original) => {
  const real = await original<typeof import("../system/Pressable")>();
  return {
    ...real,
    Pressable: (p: Parameters<typeof real.Pressable>[0]) => {
      if (p.testID) presses.set(p.testID, p as Record<string, unknown>);
      return <real.Pressable {...p} />;
    },
  };
});
const menus: { groups: { label: string; onPress: () => void }[][] }[] = [];
vi.mock("../system/OverflowMenu", () => ({
  OverflowMenu: (p: (typeof menus)[number]) => {
    menus.push(p);
    return null;
  },
}));
vi.mock("./OptionsRow", async () => {
  const { View } = await import("@/test/native-host");
  return {
    OptionsRow: ({ chips }: { chips: { key: string }[] }) => (
      <View testID="options" chips={chips.map((c) => c.key)} />
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { WhatStep } = await import("./WhatStep");
const { themeFor } = await import("../theme-map");
type Props = import("./WhatStep").WhatStepProps;

const group = { id: "g" as Id, name: "Alimentation" } as Group;
const row = (over: Partial<WhatRow>): WhatRow => ({
  key: "line:courses",
  title: "Courses",
  subtitle: null,
  trailing: { text: "reste 13 €", over: false },
  avatar: { kind: "group", group },
  spoken: "Courses, reste 13 euros, enregistrer",
  pick: { kind: "line", lineId: "courses" as Id, due: false, planned: 3500 },
  named: false,
  selected: false,
  ...over,
});
const carrefour = row({
  key: "name:carrefour",
  title: "Carrefour",
  subtitle: "Courses",
  avatar: { kind: "group", group, emoji: "🛒" },
  spoken: "Carrefour, Courses, reste 13 euros, enregistrer",
  pick: {
    kind: "name",
    name: "Carrefour",
    memory: { lineId: "courses" as Id, emoji: "🛒", accountId: null },
  },
  named: true,
});
const sorties = row({
  key: "line:sorties",
  title: "Sorties",
  trailing: { text: "20 € de plus", over: true },
  spoken: "Sorties, 20 euros de dépassement, enregistrer",
});
const create = row({
  key: "create",
  title: "Créer « Pressing »",
  subtitle: "Hors plan",
  trailing: null,
  avatar: { kind: "unplanned", emoji: "👔" },
  spoken: "Créer « Pressing », Hors plan, enregistrer",
  pick: { kind: "create", name: "Pressing", emoji: "👔", lineId: null },
  named: true,
});
const none = row({
  key: "none",
  title: "Sans nom, hors plan",
  trailing: null,
  avatar: { kind: "unplanned", emoji: null },
  spoken: "Sans nom, hors plan, enregistrer",
  pick: { kind: "none" },
});

function screen(over: Partial<Props> = {}) {
  const calls = {
    back: vi.fn(),
    amount: vi.fn(),
    row: vi.fn(),
    long: vi.fn(),
    line: vi.fn(),
    all: vi.fn(),
    submit: vi.fn(),
    save: vi.fn(),
  };
  const props: Props = {
    amount: "4,20 €",
    amountSpoken: "Montant : 4 euros 20",
    onBack: calls.back,
    onAmount: calls.amount,
    query: "",
    onQuery: () => {},
    onSubmitQuery: calls.submit,
    rows: [carrefour, row({}), sorties, none],
    onRow: calls.row,
    onEmoji: calls.long,
    onLine: calls.line,
    onAllLines: calls.all,
    options: [
      {
        key: "account",
        icon: "account_balance_wallet",
        label: "Compte courant",
        spoken: "Compte : Compte courant",
        onPress: () => {},
      },
    ],
    save: null,
    saving: false,
    bottomInset: 0,
    ...over,
  };
  const element = <WhatStep {...props} />;
  return { tree: render(element), element, calls };
}

const rowNode = (tree: Tree, key: string): HostNode => {
  const found = tree.nodes.find((n) => n.props.testID === `what-row-${key}`);
  if (!found) throw new Error(`no row ${key}`);
  return found;
};
const call = (node: HostNode | undefined, prop: string) =>
  (node?.props[prop] as (() => void) | undefined)?.();

describe("WhatStep (add.md § Screen 2)", () => {
  it("the bottom panel is the options and the save: its height and the snackbar's room (G-7)", () => {
    const onPanelLayout = vi.fn();
    const { tree } = screen({
      save: { label: "Enregistrer", onPress: () => {} },
      onPanelLayout,
      snackbarHeight: 56,
    });
    const panel = tree.nodes.find((n) => n.props.testID === "what-panel");
    expect(panel?.props.onLayout).toBe(onPanelLayout);
    const inside = (id: string) => {
      let at = tree.nodes.find((n) => n.props.testID === id);
      while (at && at !== panel) {
        const parent = at.parent;
        at = tree.nodes.find((n) => n.id === parent);
      }
      return at === panel;
    };
    expect(inside("options")).toBe(true);
    expect(inside("what-save")).toBe(true);
    const list = tree.nodes.find((n) => n.props.contentContainerStyle);
    expect(list?.props.contentContainerStyle).toEqual({ paddingBottom: 56 });
  });

  it("keeps the snackbar's room once given: the rows don't shift when it goes (G-7)", async () => {
    const at = (snackbarHeight: number) => screen({ snackbarHeight }).element;
    const root = await mount(at(0));
    expect(rooms.at(-1)).toBe(0);
    await root.rerender(at(56));
    expect(rooms.at(-1)).toBe(56);
    // It timed out: a list scrolled to its end would jump under the thumb.
    await root.rerender(at(0));
    expect(rooms.at(-1)).toBe(56);
    // A taller one takes more, a shorter one gives nothing back.
    await root.rerender(at(76));
    expect(rooms.at(-1)).toBe(76);
    await root.rerender(at(56));
    expect(rooms.at(-1)).toBe(76);
    await root.unmount();
  });

  it("the search: C’était quoi ?, not focused on arrival; its action key picks the first row", () => {
    const { tree, calls } = screen();
    const search = tree.nodes.find((n) => n.props.testID === "search");
    expect(search?.props.label).toBe("C’était quoi ?");
    expect(search?.props.autoFocus).toBeUndefined();
    call(search, "onSubmit");
    expect(calls.submit).toHaveBeenCalledOnce();
  });

  it("the rows in order, each one node spoken with its action", () => {
    const { tree } = screen();
    const rows = tree.nodes.filter((n) =>
      String(n.props.testID ?? "").startsWith("what-row-"),
    );
    expect(rows.map((n) => n.props.accessibilityLabel)).toEqual([
      "Carrefour, Courses, reste 13 euros, enregistrer",
      "Courses, reste 13 euros, enregistrer",
      "Sorties, 20 euros de dépassement, enregistrer",
      "Sans nom, hors plan, enregistrer",
    ]);
    for (const n of rows) {
      expect(n.props.accessible).toBe(true);
      expect(n.props.accessibilityRole).toBe("button");
      expect(n.style.minHeight).toBe(size.listOneLine);
    }
  });

  it("a tap gives the row", () => {
    const { tree, calls } = screen();
    call(rowNode(tree, "line:courses"), "onPress");
    expect(calls.row).toHaveBeenCalledWith(row({}));
  });

  it("while saving a tap does nothing", () => {
    const { tree, calls } = screen({ saving: true });
    call(rowNode(tree, "line:courses"), "onPress");
    expect(calls.row).not.toHaveBeenCalled();
    expect(rowNode(tree, "line:courses").props.accessibilityState).toEqual({
      selected: false,
      busy: true,
    });
  });

  it("opens the emoji picker without saving on a new, remembered or unnamed expense", () => {
    const { tree, calls } = screen({
      rows: [carrefour, create, none, sorties],
    });
    for (const r of [carrefour, create]) {
      call(
        tree.nodes.find((n) => n.props.testID === `what-emoji-${r.key}`),
        "onPress",
      );
      expect(calls.long).toHaveBeenLastCalledWith(r);
    }
    call(
      tree.nodes.find((n) => n.props.testID === "what-avatar-none"),
      "onPress",
    );
    expect(calls.long).toHaveBeenLastCalledWith(none);
    expect(calls.row).not.toHaveBeenCalled();
    expect(
      tree.nodes.some((n) => n.props.testID === "what-emoji-line:sorties"),
    ).toBe(false);
  });

  // D14.7: _Sans nom_'s avatar is the emoji button (add.md § Sans nom).
  it("_Sans nom_: its avatar is the emoji button, with TalkBack's _Choisir l’émoji_; no text button", () => {
    const { tree, calls } = screen({ rows: [carrefour, none] });
    expect(tree.nodes.some((n) => n.props.testID === "what-emoji-none")).toBe(
      false,
    );
    const avatar = tree.nodes.find(
      (n) => n.props.testID === "what-avatar-none",
    );
    expect(avatar?.props.accessibilityLabel).toBe(
      "Émoji de cette dépense, Sans nom, hors plan",
    );
    expect(avatar?.props.accessibilityRole).toBe("button");
    const main = rowNode(tree, "none");
    expect(main.props.accessibilityActions).toEqual([
      { name: "activate" },
      { name: "emoji", label: "Choisir l’émoji" },
    ]);
    (
      main.props.onAccessibilityAction as (e: {
        nativeEvent: { actionName: string };
      }) => void
    )({ nativeEvent: { actionName: "emoji" } });
    expect(calls.long).toHaveBeenLastCalledWith(none);
    expect(calls.row).not.toHaveBeenCalled();
  });

  // A release after a hold counts as a tap unless the row takes the hold, and
  // a tap here saves (AN-36).
  it("a hold on a row with no menu keeps the hold: it never saves", () => {
    const { tree, calls } = screen();
    for (const key of ["line:courses", "line:sorties", "none"]) {
      const node = rowNode(tree, key);
      expect(node.props.onLongPress, key).toBeTypeOf("function");
      call(node, "onLongPress");
    }
    expect(calls.row).not.toHaveBeenCalled();
    expect(calls.long).not.toHaveBeenCalled();
  });

  it("TalkBack has a named row's menu as actions; a bare line row has none (LG-14)", () => {
    const { tree, calls } = screen();
    const named = rowNode(tree, "name:carrefour");
    expect(named.props.accessibilityActions).toEqual([
      { name: "activate" },
      { name: "line", label: "Ligne…" },
      { name: "emoji", label: "Changer l’émoji" },
    ]);
    const act = named.props.onAccessibilityAction as (e: {
      nativeEvent: { actionName: string };
    }) => void;
    act({ nativeEvent: { actionName: "line" } });
    expect(calls.line).toHaveBeenCalledWith(carrefour);
    act({ nativeEvent: { actionName: "emoji" } });
    expect(calls.long).toHaveBeenCalledWith(carrefour);
    expect(calls.row).not.toHaveBeenCalled();
    const bare = rowNode(tree, "line:courses");
    expect(bare.props.accessibilityActions).toBeUndefined();
    // No line to pick: the emoji alone.
    expect(
      rowNode(screen({ onAllLines: null }).tree, "name:carrefour").props
        .accessibilityActions,
    ).toEqual([
      { name: "activate" },
      { name: "emoji", label: "Changer l’émoji" },
    ]);
  });

  it("a hold on a named row opens its menu, and saves nothing (LG-14)", async () => {
    menus.length = 0;
    const { element, calls } = screen({ rows: [carrefour] });
    const root = await mount(element);
    expect(menus).toEqual([]);
    const held = presses.get("what-row-name:carrefour");
    await live(held?.onLongPress as () => void);
    const items = menus.at(-1)?.groups.flat() ?? [];
    expect(items.map((i) => i.label)).toEqual(["Ligne…", "Changer l’émoji"]);
    items[0]?.onPress();
    expect(calls.line).toHaveBeenCalledWith(carrefour);
    items[1]?.onPress();
    expect(calls.long).toHaveBeenCalledWith(carrefour);
    expect(calls.row).not.toHaveBeenCalled();
    await root.unmount();
  });

  describe("over its plan: the overspend tag (round 2, item 7)", () => {
    const light = themeFor("light");

    it("says _20 € de plus_ in ink weight 600, never red, never pencil", () => {
      const { tree } = screen();
      const text = tree.text("20 € de plus");
      expect(text.style).toMatchObject({
        fontFamily: "PocketNum-SemiBold",
        color: light.pocket.over,
      });
      expect(text.style.color).not.toBe(light.colors.error);
      expect(text.style.color).not.toBe(light.pocket.pencil);
    });

    it("sits in the tag (surfaceContainerHigh, corner.small), led by the 12dp hatch swatch", () => {
      const { tree } = screen();
      const text = tree.text("20 € de plus");
      const tag = tree.parentOf(text);
      expect(tag.style).toMatchObject({
        backgroundColor: light.colors.surfaceContainerHigh,
        borderRadius: corner.small,
        paddingVertical: 1,
        paddingEnd: 6,
      });
      const items = tree.nodes.filter((n) => n.parent === tag.id);
      const swatch = items.find((n) => n.style.width === 12);
      expect(swatch).toBeDefined();
      expect(items.indexOf(swatch as HostNode)).toBeLessThan(
        items.indexOf(text),
      );
      expect(
        tree.nodes.some(
          (n) => n.parent === swatch?.id && n.props.svg === "Svg",
        ),
      ).toBe(true);
    });

    it("at 200 % font, the tag goes under the title, uncut", () => {
      device.fontScale = 2;
      try {
        const { tree } = screen();
        const title = tree.text("Sorties");
        const text = tree.text("20 € de plus");
        // tag → its holder → the texts column, which holds the title.
        const holder = tree.parentOf(tree.parentOf(text));
        expect(holder.parent).toBe(tree.parentOf(title).id);
      } finally {
        device.fontScale = 1;
      }
    });

    it("keeps the row one TalkBack node, its label as before", () => {
      const { tree } = screen();
      expect(rowNode(tree, "line:sorties").props.accessibilityLabel).toBe(
        "Sorties, 20 euros de dépassement, enregistrer",
      );
    });
  });

  describe("at 200 % font (font-scale.ts: from 130 %, nothing is cut)", () => {
    afterEach(() => {
      device.fontScale = 1;
    });
    // Carrefour's own "reste 13 €": the one in the same pressable as its title.
    const leftOf = (tree: Tree, title: HostNode) => {
      const row = tree.nodes.find(
        (n) => n.props.testID === "what-row-name:carrefour",
      );
      if (!row) throw new Error("no Carrefour row");
      const inRow = (n: HostNode): boolean =>
        n.parent === row.id || (n.parent !== null && inRow(tree.parentOf(n)));
      const left = tree.nodes.find(
        (n) => n.type === "Text" && n.text === "reste 13 €" && inRow(n),
      );
      if (!left || !inRow(title)) throw new Error("no reste 13 € by Carrefour");
      return left;
    };

    it("what's left goes under the texts; title and subtitle wrap", () => {
      device.fontScale = 2;
      const { tree } = screen();
      const title = tree.text("Carrefour");
      expect(title.props.numberOfLines).toBeUndefined();
      expect(tree.text("Courses").props.numberOfLines).toBeUndefined();
      expect(tree.parentOf(leftOf(tree, title)).id).toBe(
        tree.parentOf(title).id,
      );
    });

    it("at 100 %, the title keeps one line and what's left sits beside it", () => {
      const { tree } = screen();
      const title = tree.text("Carrefour");
      expect(title.props.numberOfLines).toBe(1);
      expect(tree.parentOf(leftOf(tree, title)).id).not.toBe(
        tree.parentOf(title).id,
      );
    });
  });

  it("Créer « … » carries Ligne…, which opens the line sheet", () => {
    const { tree, calls } = screen({
      query: "Pressing",
      rows: [create, none],
    });
    const line = tree.nodes.find((n) => n.props.testID === "what-create-line");
    expect(line?.props.button).toBe("Ligne…");
    call(line, "onPress");
    expect(calls.line).toHaveBeenCalledOnce();
    expect(rowNode(tree, "create").props.onLongPress).toBeDefined();
  });

  it("Toutes les lignes after the rows; hidden when there is no line", () => {
    const { tree, calls } = screen();
    const all = tree.nodes.find((n) => n.props.testID === "what-all-lines");
    expect(all?.props.button).toBe("Toutes les lignes");
    call(all, "onPress");
    expect(calls.all).toHaveBeenCalledOnce();
    const empty = screen({ onAllLines: null }).tree;
    expect(empty.nodes.some((n) => n.props.testID === "what-all-lines")).toBe(
      false,
    );
  });

  it("← goes back, the amount opens screen 1", () => {
    const { tree, calls } = screen();
    call(
      tree.nodes.find((n) => n.props.accessibilityLabel === "Retour"),
      "onPress",
    );
    call(
      tree.nodes.find((n) => n.props.testID === "what-amount"),
      "onPress",
    );
    expect(calls.back).toHaveBeenCalledOnce();
    expect(calls.amount).toHaveBeenCalledOnce();
    expect(tree.text("4,20 €")).toBeDefined();
  });

  it("the options row at the bottom", () => {
    const { tree } = screen();
    const options = tree.nodes.find((n) => n.props.testID === "options");
    expect(options?.props.chips).toEqual(["account"]);
  });

  it("a transfer: its ends instead of the search, no rows, and Enregistrer", () => {
    const { tree, calls } = screen({
      transfer: <View testID="ends" />,
      save: { label: "Enregistrer", onPress: () => calls.save() },
    });
    expect(tree.nodes.some((n) => n.props.testID === "search")).toBe(false);
    expect(tree.nodes.some((n) => n.props.testID === "ends")).toBe(true);
    expect(
      tree.nodes.some((n) => String(n.props.testID).startsWith("what-row-")),
    ).toBe(false);
    const save = tree.nodes.find((n) => n.props.testID === "what-save");
    expect(save?.props.button).toBe("Enregistrer");
    call(save, "onPress");
    expect(calls.save).toHaveBeenCalledOnce();
  });

  it("an edit ends with Enregistrer les modifications; the selected row says so", () => {
    const selected = row({
      selected: true,
      spoken: "Courses, reste 13 euros, sélectionnée",
    });
    const { tree } = screen({
      rows: [selected, none],
      save: { label: "Enregistrer les modifications", onPress: () => {} },
    });
    const save = tree.nodes.find((n) => n.props.testID === "what-save");
    expect(save?.props.button).toBe("Enregistrer les modifications");
    expect(rowNode(tree, "line:courses").props.accessibilityState).toEqual({
      selected: true,
      busy: false,
    });
  });
});
