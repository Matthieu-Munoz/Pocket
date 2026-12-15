// A transaction's detail row at large text (10-accessibility § Text size and
// zoom). The 7c walk at 200 %: the label's column broke _Description_ in
// the middle of the word (_Descripti_ / _on_). From 130 % (`stacksAt`) the
// label sits above its value, each on the row's full width.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return { Icon: () => <View testID="icon" /> };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { ReadRow } = await import("./ReadRow");

const row = {
  key: "description",
  icon: "notes",
  label: "Description",
  value: "Croquettes",
} as const;

describe("A detail row", () => {
  beforeEach(() => {
    device.fontScale = 1;
  });

  it("puts label and value side by side at 100 %", () => {
    const tree = render(<ReadRow row={row} />);
    const both = tree.commonParent(
      tree.text("Description"),
      tree.text("Croquettes"),
    );
    expect(both.style.flexDirection).toBe("row");
  });

  it("stacks the label above its value from 130 %", () => {
    device.fontScale = 1.3;
    const tree = render(<ReadRow row={row} />);
    const both = tree.commonParent(
      tree.text("Description"),
      tree.text("Croquettes"),
    );
    expect(both.style.flexDirection ?? "column").toBe("column");
    expect(both.style.flex).toBe(1);
  });

  it("takes Pocket's focus ring, not Android's grey rectangle", () => {
    const tree = render(<ReadRow row={row} onPress={() => {}} />);
    const button = tree.nodes.find((n) => n.type === "Pressable");
    expect(button?.props.android_ripple).toEqual({ color: "transparent" });
  });

  it("says label and value as one stop", () => {
    const tree = render(<ReadRow row={row} />);
    const stop = tree.nodes.find((n) => n.props.accessible === true);
    expect(stop?.props.accessibilityLabel).toBe("Description, Croquettes");
  });
});
