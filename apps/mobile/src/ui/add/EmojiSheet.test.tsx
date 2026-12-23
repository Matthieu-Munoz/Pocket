// The emoji sheet (add.md § The sheet Émoji): a search field _Rechercher un
// émoji_, _Aucun émoji_ first, _Récents_ (the last 12 used) when the search
// is empty, then the set's grid (about 150) in 6 columns of 48dp cells, or
// _Aucun émoji pour « … »_ when nothing matches. Each cell is a radio spoken
// as the emoji itself and drawn as its Fluent image; one tap picks and
// closes.
import { EXPENSE_EMOJIS, searchEmojis } from "@pocket/shared";
import { size } from "@pocket/tokens";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { type HostNode, render, type Tree } from "@/test/native-host";

/** The search field's last props, and the emojis drawn since it was reset. */
const seen = vi.hoisted(() => ({
  search: {} as {
    value: string;
    onChange: (query: string) => void;
    onClear: () => void;
  },
  grid: 0,
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("./sheets", async () => {
  const { View } = await import("@/test/native-host");
  return {
    // The sheet itself: its title, its search field, and `close` as a spy
    // the test reads.
    AddSheet: ({
      title,
      header,
      children,
      onClose,
    }: {
      title: string;
      header?: ReactNode | ((close: () => void) => ReactNode);
      onClose: () => void;
      children: (close: () => void, sheet: { maxHeight: number }) => ReactNode;
    }) => (
      <View testID={`sheet:${title}`}>
        {typeof header === "function" ? header(onClose) : header}
        {children(onClose, { maxHeight: 400 })}
      </View>
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable } = await import("@/test/native-host");
  return {
    Button: (p: { label: string; onPress: () => void }) => (
      <Pressable testID={`button:${p.label}`} onPress={p.onPress} />
    ),
  };
});
vi.mock("../system/SearchField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    SearchField: (props: Record<string, unknown>) => {
      seen.search = props as typeof seen.search;
      return <View testID="search" {...props} />;
    },
  };
});
vi.mock("../emoji/Emoji", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Emoji: ({ emoji, size }: { emoji: string; size: number }) => {
      seen.grid += 1;
      return <View testID={`emoji:${emoji}`} emoji={emoji} size={size} />;
    },
  };
});
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { themeFor } = await import("../theme-map");
const { EmojiSheet, EmojiPicker, EMOJI_COLUMNS, EMOJI_SHEET_COPY, RECENT_MAX } =
  await import("./EmojiSheet");

const radios = (tree: Tree) =>
  tree.nodes.filter((n) => n.props.accessibilityRole === "radio");
const labels = (cells: HostNode[]) =>
  cells.map((c) => c.props.accessibilityLabel);
const inside = (tree: Tree, testID: string) => {
  const box = tree.nodes.find((n) => n.props.testID === testID);
  if (!box) throw new Error(`no ${testID}`);
  const within = (n: HostNode): boolean => {
    if (n.parent === null) return false;
    if (n.parent === box.id) return true;
    const up = tree.nodes.find((x) => x.id === n.parent);
    return up ? within(up) : false;
  };
  return radios(tree).filter(within);
};

describe("EmojiSheet", () => {
  it("a name's sheet has Ligne…, which opens once this one is gone (LG-14)", () => {
    const order: string[] = [];
    const tree = render(
      <EmojiSheet
        selected={null}
        onLine={() => order.push("line")}
        onPick={() => {}}
        onClose={() => order.push("closed")}
      />,
    );
    const button = tree.nodes.find((n) => n.props.testID === "button:Ligne…");
    (button?.props.onPress as (() => void) | undefined)?.();
    expect(order).toEqual(["closed", "line"]);
    // Elsewhere (the editor) there is none.
    const plain = render(
      <EmojiSheet selected={null} onPick={() => {}} onClose={() => {}} />,
    );
    expect(plain.nodes.some((n) => n.props.testID === "button:Ligne…")).toBe(
      false,
    );
  });

  it("is titled Émoji: the search field, Aucun émoji first, then the whole set, each spoken as itself", () => {
    const tree = render(
      <EmojiSheet
        selected={null}
        recent={[]}
        onPick={() => {}}
        onClose={() => {}}
      />,
    );
    expect(tree.nodes.some((n) => n.props.testID === "sheet:Émoji")).toBe(true);
    const search = tree.nodes.find((n) => n.props.testID === "search");
    expect(search?.props.label).toBe("Rechercher un émoji");
    expect(search?.props.value).toBe("");
    // The search comes before every cell.
    expect(search?.id).toBeLessThan(radios(tree)[0]?.id ?? 0);
    const cells = radios(tree);
    expect(labels(cells)).toEqual(["Aucun émoji", ...EXPENSE_EMOJIS]);
    expect(EXPENSE_EMOJIS.length).toBeGreaterThanOrEqual(140);
    expect(cells[0]?.props.accessibilityState).toEqual({ checked: true });
    expect(cells[1]?.props.accessibilityState).toEqual({ checked: false });
    // No Récents with no history.
    expect(() => tree.text("Récents")).toThrow();
  });

  it("_Sans nom_'s: its own title and the line that says it isn't kept (D14.7)", () => {
    const tree = render(
      <EmojiSheet
        selected={null}
        title="Émoji de cette dépense"
        supporting="Il s’affiche dans Activité. Il n’est pas retenu."
        onPick={() => {}}
        onClose={() => {}}
      />,
    );
    expect(
      tree.nodes.some((n) => n.props.testID === "sheet:Émoji de cette dépense"),
    ).toBe(true);
    expect(
      tree.nodes.some(
        (n) => n.text === "Il s’affiche dans Activité. Il n’est pas retenu.",
      ),
    ).toBe(true);
  });

  it("draws every cell with the Fluent Emoji, at the icon's size", () => {
    const tree = render(
      <EmojiSheet
        selected={null}
        recent={[]}
        onPick={() => {}}
        onClose={() => {}}
      />,
    );
    const cells = radios(tree).slice(1);
    for (const cell of cells.slice(0, 5)) {
      // Inside the cell's circle.
      const circle = tree.nodes.find((n) => n.parent === cell.id);
      const drawn = tree.nodes.find(
        (n) =>
          n.parent === circle?.id &&
          n.props.testID === `emoji:${cell.props.accessibilityLabel}`,
      );
      expect(drawn?.props.size).toBe(size.icon);
    }
    // No glyph as text: the image (or its own fallback) draws it.
    expect(
      tree.nodes.some((n) => n.type === "Text" && n.text === EXPENSE_EMOJIS[0]),
    ).toBe(false);
  });

  it("checks the chosen one; cells are 48dp, 6 to a row", () => {
    const tree = render(
      <EmojiSheet
        selected="💊"
        recent={[]}
        onPick={() => {}}
        onClose={() => {}}
      />,
    );
    const checked = radios(tree).filter(
      (c) => (c.props.accessibilityState as { checked: boolean }).checked,
    );
    expect(labels(checked)).toEqual(["💊"]);
    const cell = radios(tree)[1]?.style ?? {};
    expect(cell.width).toBe(size.touchTarget);
    expect(cell.height).toBe(size.touchTarget);
    expect(EMOJI_COLUMNS).toBe(6);
    const grid = tree.nodes.find((n) => n.props.testID === "emoji-grid");
    expect(grid?.style.width).toBe(6 * size.touchTarget);
  });

  it("draws the chosen one's circle inside the cell, not on the pressable (a borderless ripple takes the pressable's background on Android)", () => {
    const { colors } = themeFor("light");
    const tree = render(
      <EmojiSheet
        selected="💊"
        recent={[]}
        onPick={() => {}}
        onClose={() => {}}
      />,
    );
    const circleOf = (label: string) => {
      const cell = radios(tree).find(
        (c) => c.props.accessibilityLabel === label,
      );
      if (!cell) throw new Error(`no cell ${label}`);
      expect(cell.style.backgroundColor).toBeUndefined();
      return tree.nodes.find(
        (n) => n.parent === cell.id && n.style.borderRadius !== undefined,
      );
    };
    const on = circleOf("💊");
    expect(on?.style.backgroundColor).toBe(colors.secondaryContainer);
    expect(on?.style.width).toBe(size.touchTarget);
    expect(on?.style.height).toBe(size.touchTarget);
    expect(circleOf("🥖")?.style.backgroundColor).toBeUndefined();
  });

  it("one tap picks and closes; Aucun émoji picks null", () => {
    const onPick = vi.fn();
    const onClose = vi.fn();
    const tree = render(
      <EmojiSheet
        selected="💊"
        recent={[]}
        onPick={onPick}
        onClose={onClose}
      />,
    );
    const cells = radios(tree);
    const press = (label: string) => {
      const cell = cells.find((c) => c.props.accessibilityLabel === label);
      if (!cell) throw new Error(`no cell ${label}`);
      (cell.props.onPress as () => void)();
    };
    press("🥖");
    expect(onPick).toHaveBeenLastCalledWith("🥖");
    expect(onClose).toHaveBeenCalledTimes(1);
    press("Aucun émoji");
    expect(onPick).toHaveBeenLastCalledWith(null);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("Récents after Aucun émoji, before the grid, newest first, when the search is empty", () => {
    const onPick = vi.fn();
    const onClose = vi.fn();
    const tree = render(
      <EmojiSheet
        selected="🥐"
        recent={["🥐", "🛒", "💊"]}
        onPick={onPick}
        onClose={onClose}
      />,
    );
    const header = tree.text("Récents");
    expect(header.props.accessibilityRole).toBe("header");
    const cells = radios(tree);
    expect(labels(cells.slice(0, 4))).toEqual([
      "Aucun émoji",
      "🥐",
      "🛒",
      "💊",
    ]);
    expect(cells[0]?.id).toBeLessThan(header.id);
    expect(header.id).toBeLessThan(cells[1]?.id ?? 0);
    expect(labels(inside(tree, "emoji-recent"))).toEqual(["🥐", "🛒", "💊"]);
    expect(labels(inside(tree, "emoji-grid"))).toEqual([...EXPENSE_EMOJIS]);
    // The chosen emoji is checked once, in the grid: one radio group, one choice.
    const checked = cells.filter(
      (c) =>
        (c.props.accessibilityState as { checked?: boolean } | undefined)
          ?.checked === true,
    );
    expect(checked).toHaveLength(1);
    expect(inside(tree, "emoji-grid")).toContain(checked[0]);
    // A recent cell picks and closes like any other.
    const recentCell = cells[2];
    if (!recentCell) throw new Error("no recent cell");
    (recentCell.props.onPress as () => void)();
    expect(onPick).toHaveBeenLastCalledWith("🛒");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Récents keeps 12 at most, each once, and only emojis of the set", () => {
    const set = EXPENSE_EMOJIS.slice(0, 14);
    const tree = render(
      <EmojiSheet
        selected={null}
        recent={["🦄", set[0] ?? "", ...set]}
        onPick={() => {}}
        onClose={() => {}}
      />,
    );
    expect(RECENT_MAX).toBe(12);
    expect(labels(inside(tree, "emoji-recent"))).toEqual(set.slice(0, 12));
  });
});

describe("EmojiPicker with a search", () => {
  const picker = (query: string, recent: string[] = ["🥐", "🛒"]) =>
    render(
      <EmojiPicker
        selected={null}
        recent={recent}
        query={query}
        maxHeight={400}
        onPick={() => {}}
      />,
    );

  it("filters the grid with searchEmojis, keeps Aucun émoji first, hides Récents", () => {
    const tree = picker("pai");
    const found = searchEmojis("pai");
    expect(found).toContain("🥖");
    expect(found.length).toBeLessThan(EXPENSE_EMOJIS.length);
    expect(labels(radios(tree))).toEqual(["Aucun émoji", ...found]);
    expect(() => tree.text("Récents")).toThrow();
    expect(tree.nodes.some((n) => n.props.testID === "emoji-recent")).toBe(
      false,
    );
  });

  it("a blank search is no search", () => {
    const tree = picker("   ");
    expect(labels(inside(tree, "emoji-recent"))).toEqual(["🥐", "🛒"]);
    expect(labels(inside(tree, "emoji-grid"))).toEqual([...EXPENSE_EMOJIS]);
  });

  it("says Aucun émoji pour « xyz » when nothing matches, and still offers Aucun émoji", () => {
    const tree = picker("xyz");
    expect(searchEmojis("xyz")).toEqual([]);
    // French typography (R1): a narrow no-break space inside « ».
    expect(EMOJI_SHEET_COPY.noneFor("xyz")).toBe("Aucun émoji pour « xyz »");
    const empty = tree.text("Aucun émoji pour « xyz »");
    expect(empty.props.accessibilityLiveRegion).toBe("polite");
    expect(labels(radios(tree))).toEqual(["Aucun émoji"]);
    expect(tree.nodes.some((n) => n.props.testID === "emoji-grid")).toBe(false);
  });
});

describe("the search field", () => {
  it("is pinned over the grid; typing filters it, clearing shows all", async () => {
    const root = await mount(
      <EmojiSheet selected={null} onPick={() => {}} onClose={() => {}} />,
    );
    expect(seen.search.value).toBe("");
    seen.grid = 0;
    await live(() => seen.search.onChange("pai"));
    expect(seen.search.value).toBe("pai");
    expect(seen.grid).toBe(searchEmojis("pai").length);
    seen.grid = 0;
    await live(() => seen.search.onClear());
    expect(seen.search.value).toBe("");
    expect(seen.grid).toBe(EXPENSE_EMOJIS.length);
    await root.unmount();
  });
});
