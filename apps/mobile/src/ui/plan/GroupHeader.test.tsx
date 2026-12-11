// Plan's group header at large font sizes (10-accessibility § Text size and
// zoom: up to 200 %, no clipped text, no truncated amount; system-components
// § List item: from 130 % the trailing amount moves under the headline). At
// 200 % _Abonnements_ showed "Abonneme…": the name now wraps, and from 130 %
// the total goes under it, as the band headers do. The avatar, the chevron
// and the group's ⋮ stay on the row.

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
    MoneyText: ({ cents }: { cents: number }) => (
      <Text testID="money">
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
vi.mock("./GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { GroupHeader } = await import("./GroupHeader");
const { View } = await import("@/test/native-host");

const section: GroupSection = {
  group: W.groups.find((g) => g.id === X.groups.abonnements) as Group,
  total: 4297 as Cents,
  lines: [],
  rows: [],
};

function renderHeader() {
  const tree = render(
    <GroupHeader
      section={section}
      expanded
      onToggle={() => {}}
      trailing={<View testID="more" />}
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
    expect(row.type).toBe("Pressable");
    expect(row.style.flexDirection).toBe("row");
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
});
