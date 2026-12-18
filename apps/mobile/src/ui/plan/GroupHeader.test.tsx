// Plan's group header at large font sizes (10-accessibility § Text size and
// zoom: up to 200 %, no clipped text, no truncated amount; system-components
// § List item: from 130 % the trailing amount moves under the headline). At
// 200 % _Abonnements_ showed "Abonneme…": the name now wraps, and from 130 %
// the total goes under it, as the band headers do. The chevron and the avatar
// stay on the row. Wave 7g (audit P3, X1, X2): the chevron leads, the total
// is last, heavier than its lines and on their column; the menu is a long
// press.

import type { Cents, Group } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";
import type { GroupSection } from "./plan-data";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => false,
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("../pocket/MoneyText", async () => {
  const { Text } = await import("@/test/native-host");
  const { formatMoney } = await import("@pocket/shared");
  return {
    MoneyText: ({ cents, strong }: { cents: number; strong?: boolean }) => (
      <Text testID="money" strong={strong}>
        {formatMoney(cents, { centsMode: "hideZero" })}
      </Text>
    ),
  };
});
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});
vi.mock("../pocket/GroupAvatar", async () => {
  const { View } = await import("@/test/native-host");
  return { GroupAvatar: () => <View testID="avatar" /> };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { GroupHeader } = await import("./GroupHeader");

const section: GroupSection = {
  group: W.groups.find((g) => g.id === X.groups.abonnements) as Group,
  total: 4297 as Cents,
  lines: [],
  rows: [],
};

const onToggle = vi.fn();
const onMenu = vi.fn();

function renderHeader() {
  const tree = render(
    <GroupHeader
      section={section}
      expanded
      onToggle={onToggle}
      onMenu={onMenu}
    />,
  );
  const name = tree.text("Abonnements");
  const total = tree.nodes.find((n) => n.props.testID === "money");
  const chevron = tree.nodes.find((n) => n.props.testID === "icon-expand_more");
  if (!total || !chevron) throw new Error("no total or chevron");
  return { tree, name, total, chevron };
}

describe.each([1, 1.3, 2])("Plan's group header at font scale %s", (scale) => {
  beforeEach(() => {
    device.fontScale = scale;
  });

  it("never cuts the group's name", () => {
    const { name } = renderHeader();
    expect(name.props.numberOfLines).toBeUndefined();
  });
});

describe("Plan's group header", () => {
  it("keeps the name and the total on the row below 130 %", () => {
    device.fontScale = 1;
    const { tree, name, total } = renderHeader();
    const row = tree.commonParent(name, total);
    expect(row.style).toMatchObject({ flex: 1, flexDirection: "row" });
  });

  it("puts the total under the name at 200 %, the chevron still on the row", () => {
    device.fontScale = 2;
    const { tree, name, total, chevron } = renderHeader();
    const column = tree.commonParent(name, total);
    expect(column.type).toBe("View");
    expect(column.style).toMatchObject({
      flex: 1,
      flexDirection: "column",
      alignItems: "flex-start",
    });
    const row = tree.parentOf(column);
    expect(row.type).toBe("Pressable");
    expect(row.style.flexDirection).toBe("row");
    expect(tree.commonParent(column, chevron).id).toBe(row.id);
  });

  it("reads chevron, icon, name, then the total, with nothing after it", () => {
    device.fontScale = 1;
    const { tree, name, total, chevron } = renderHeader();
    const avatar = tree.nodes.find((n) => n.props.testID === "avatar");
    expect([chevron.id, avatar?.id ?? -1, name.id, total.id]).toEqual(
      [chevron.id, avatar?.id ?? -1, name.id, total.id].sort((a, b) => a - b),
    );
    expect(tree.nodes.at(-1)?.id).toBe(total.id);
    expect(total.props.strong).toBe(true);
  });

  it("starts the name and ends the total where its lines do", () => {
    device.fontScale = 1;
    const { tree } = renderHeader();
    const root = tree.nodes.find((n) => n.type === "Pressable");
    const { paddingStart, paddingEnd, gap } = (root?.style ?? {}) as Record<
      string,
      number
    >;
    // Chevron 24 and avatar 24, each with its gap: the line names' 72.
    expect((paddingStart ?? 0) + 24 + 24 + 2 * (gap ?? 0)).toBe(72);
    expect(paddingEnd).toBe(16);
  });

  it("opens its menu on a long press, named for TalkBack", () => {
    const { tree } = renderHeader();
    const stop = tree.nodes.find((n) => n.type === "Pressable");
    if (!stop) throw new Error("no header");
    expect(stop.props.accessibilityActions).toEqual([
      { name: "activate" },
      { name: "longpress", label: "Plus d’actions" },
    ]);
    (stop.props.onLongPress as () => void)();
    const act = stop.props.onAccessibilityAction as (e: unknown) => void;
    act({ nativeEvent: { actionName: "longpress" } });
    expect(onMenu).toHaveBeenCalledTimes(2);
    act({ nativeEvent: { actionName: "activate" } });
    expect(onToggle).toHaveBeenCalledOnce();
  });
});
