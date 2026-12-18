// The × of a reading, on the pocket's label line (FX-07).
import { size, type } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/IconButton", async () => {
  const { View } = await import("@/test/native-host");
  return { IconButton: () => <View testID="close" /> };
});

const { PocketClose } = await import("./PocketClose");

const box = (fontScale: number) => {
  device.fontScale = fontScale;
  const tree = render(
    <PocketClose label="Tout afficher" color="ink" onPress={() => {}} />,
  );
  device.fontScale = 1;
  const node = tree.nodes.find((n) => n.props.testID === "close");
  if (!node) throw new Error("no button");
  return tree.parentOf(node).style;
};

describe("PocketClose", () => {
  it("is centred on the label's line, whose height it keeps, at any text size", () => {
    for (const scale of [1, 1.3, 2]) {
      const { marginTop, marginBottom } = box(scale);
      const line = type.titleMedium.lineHeight * scale;
      expect(Number(marginTop) + size.touchTarget / 2).toBeCloseTo(line / 2);
      expect(
        Number(marginTop) + size.touchTarget + Number(marginBottom),
      ).toBeCloseTo(line);
    }
  });

  it("draws its cross to the content's end: 12 of target and 5 of glyph out", () => {
    expect(box(1).marginEnd).toBe(-17);
  });
});
