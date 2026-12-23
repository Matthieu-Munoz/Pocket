// A choice held opens its menu, as TalkBack's _Plus d’actions_ does, outside
// the tile: a press in the menu's sheet is never the tile's (LG-69).
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Tile = {
  accessibilityLabel: string;
  onPress: () => void;
  onLongPress?: () => void;
  onLayout?: (e: unknown) => void;
  accessibilityActions?: { name: string; label: string }[];
  onAccessibilityAction: (e: unknown) => void;
};
const tiles = vi.hoisted(() => new Map<string, unknown>());
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/RingPressable", () => ({
  RingPressable: (p: Tile) => {
    tiles.set(p.accessibilityLabel, p);
    return null;
  },
}));
vi.mock("../system/SelectedLayer", () => ({ SelectedLayer: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
const { Choices } = await import("./ActivityChoices");
const tile = (name: string) => tiles.get(name) as Tile;
const items = [
  { id: "1", name: "Travail" },
  { id: "2", name: "Cadeau" },
];

it("opens under the tile held, and puts it away", async () => {
  const menu = vi.fn(
    (_item: unknown, _at: unknown, _close: () => void) => null,
  );
  const root = await mount(
    <Choices items={items} onPick={() => {}} single menu={menu} />,
  );
  tile("Cadeau").onLayout?.({
    nativeEvent: { layout: { x: 0, y: 56, width: 300, height: 48 } },
  });
  expect(menu).not.toHaveBeenCalled();
  await live(() => tile("Cadeau").onLongPress?.());
  expect(menu).toHaveBeenLastCalledWith(
    items[1],
    { top: 104, left: 252, width: 48 },
    expect.any(Function),
  );
  const calls = menu.mock.calls.length;
  await live(() => menu.mock.calls.at(-1)?.[2]());
  expect(menu.mock.calls).toHaveLength(calls);
  expect(tile("Travail").accessibilityActions?.[0]?.label).toBe(
    "Plus d’actions",
  );
  await live(() =>
    tile("Travail").onAccessibilityAction({
      nativeEvent: { actionName: "more" },
    }),
  );
  expect(menu.mock.calls.at(-1)?.[0]).toBe(items[0]);
  await root.unmount();
});

it("with no menu, a hold is nothing", async () => {
  const root = await mount(<Choices items={items} onPick={() => {}} />);
  expect(tile("Travail").onLongPress).toBeUndefined();
  expect(tile("Travail").accessibilityActions).toBeUndefined();
  await root.unmount();
});
