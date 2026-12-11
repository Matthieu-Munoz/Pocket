// A row's avatar (pocket-components § Avatars, quick add § Names
// everywhere): a named operation's own emoji takes the icon's place, in the
// group's circle when it has a line and in the dashed circle when it hasn't;
// with no emoji, the group's icon or `more_horiz` as before.
import type { Group } from "@pocket/shared";
import { size } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-svg", () => {
  const Nothing = () => null;
  return { default: Nothing, Circle: Nothing };
});
vi.mock("../emoji/Emoji", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Emoji: (props: Record<string, unknown>) => (
      <View testID="emoji" {...props} />
    ),
  };
});
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: (props: Record<string, unknown>) => <View testID="icon" {...props} />,
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { ActivityAvatar } = await import("./ActivityAvatar");

const courses = {
  id: "g",
  name: "Courses",
  icon: "shopping_cart",
  color: "menthe",
} as unknown as Group;

const find = (tree: ReturnType<typeof render>, id: string) =>
  tree.nodes.filter((n) => n.props.testID === id);

describe("ActivityAvatar", () => {
  it("a named row on a line: its emoji in the group's circle, sized like the icon", () => {
    const tree = render(
      <ActivityAvatar
        avatar={{ kind: "group", group: courses, emoji: "🛒" }}
      />,
    );
    const [emoji] = find(tree, "emoji");
    expect(emoji?.props).toMatchObject({ emoji: "🛒", size: size.icon });
    expect(find(tree, "icon")).toHaveLength(0);
    expect(tree.nodes[0]?.style).toMatchObject({
      width: size.avatar,
      height: size.avatar,
    });
  });

  it("a line's row with no emoji: the group's icon", () => {
    for (const emoji of [null, undefined]) {
      const tree = render(
        <ActivityAvatar avatar={{ kind: "group", group: courses, emoji }} />,
      );
      expect(find(tree, "emoji")).toHaveLength(0);
      expect(find(tree, "icon")[0]?.props.name).toBe("shopping_cart");
    }
  });

  it("no line: the emoji in the dashed circle, else more_horiz", () => {
    const named = render(
      <ActivityAvatar avatar={{ kind: "unplanned", emoji: "💊" }} />,
    );
    expect(find(named, "emoji")[0]?.props).toMatchObject({
      emoji: "💊",
      size: size.icon,
    });
    const bare = render(
      <ActivityAvatar avatar={{ kind: "unplanned", emoji: null }} />,
    );
    expect(find(bare, "emoji")).toHaveLength(0);
    expect(find(bare, "icon")[0]?.props.name).toBe("more_horiz");
  });
});
