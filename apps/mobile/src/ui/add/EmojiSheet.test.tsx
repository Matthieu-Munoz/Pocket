// The emoji sheet (add.md § Name and emoji): _Aucun émoji_, then the 48
// emojis in 6 columns of 48dp cells, each a radio spoken as the emoji
// itself; one tap picks and closes.
import { EXPENSE_EMOJIS } from "@pocket/shared";
import { size } from "@pocket/tokens";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("./sheets", async () => {
  const { View } = await import("@/test/native-host");
  return {
    // The sheet itself: its title, and `close` as a spy the test reads.
    AddSheet: ({
      title,
      children,
      onClose,
    }: {
      title: string;
      onClose: () => void;
      children: (close: () => void) => ReactNode;
    }) => <View testID={`sheet:${title}`}>{children(onClose)}</View>,
  };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { EmojiSheet, EMOJI_COLUMNS } = await import("./EmojiSheet");

const radios = (tree: ReturnType<typeof render>) =>
  tree.nodes.filter((n) => n.props.accessibilityRole === "radio");

describe("EmojiSheet", () => {
  it("is titled Émoji: Aucun émoji first, then the 48 emojis, each spoken as itself", () => {
    const tree = render(
      <EmojiSheet selected={null} onPick={() => {}} onClose={() => {}} />,
    );
    expect(tree.nodes.some((n) => n.props.testID === "sheet:Émoji")).toBe(true);
    const cells = radios(tree);
    expect(cells.map((c) => c.props.accessibilityLabel)).toEqual([
      "Aucun émoji",
      ...EXPENSE_EMOJIS,
    ]);
    expect(cells[0]?.props.accessibilityState).toEqual({ checked: true });
    expect(cells[1]?.props.accessibilityState).toEqual({ checked: false });
  });

  it("checks the chosen one; cells are 48dp, 6 to a row", () => {
    const tree = render(
      <EmojiSheet selected="💊" onPick={() => {}} onClose={() => {}} />,
    );
    const checked = radios(tree).filter(
      (c) => (c.props.accessibilityState as { checked: boolean }).checked,
    );
    expect(checked.map((c) => c.props.accessibilityLabel)).toEqual(["💊"]);
    const cell = radios(tree)[1]?.style ?? {};
    expect(cell.width).toBe(size.touchTarget);
    expect(cell.height).toBe(size.touchTarget);
    expect(EMOJI_COLUMNS).toBe(6);
    const grid = tree.nodes.find((n) => n.props.testID === "emoji-grid");
    expect(grid?.style.width).toBe(6 * size.touchTarget);
  });

  it("one tap picks and closes; Aucun émoji picks null", () => {
    const onPick = vi.fn();
    const onClose = vi.fn();
    const tree = render(
      <EmojiSheet selected="💊" onPick={onPick} onClose={onClose} />,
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
});
