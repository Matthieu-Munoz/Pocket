// FA-20, FO-15: a legend's swatch is the words' x-height, rounded, centred
// on the first line.
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);

const { LegendLine, swatchSide } = await import("./LegendLine");

const key = "dont 592,40 € de restes du mois";

describe("LegendLine", () => {
  it("draws an 8dp swatch, corners 2, in a room the line's height", () => {
    expect(swatchSide(14)).toBe(8);
    const tree = render(<LegendLine swatch="#FFE14D">{key}</LegendLine>);
    const room = tree.nodes.find((n) => n.props.testID === "legend-swatch");
    expect(room?.style).toMatchObject({ height: 20, justifyContent: "center" });
    const square = tree.nodes.find((n) => n.parent === room?.id);
    expect(square?.style).toMatchObject({
      width: 8,
      height: 8,
      borderRadius: 2,
      backgroundColor: "#FFE14D",
    });
  });

  it("draws no swatch without a colour", () => {
    const tree = render(<LegendLine swatch={null}>{key}</LegendLine>);
    expect(
      tree.nodes.find((n) => n.props.testID === "legend-swatch"),
    ).toBeUndefined();
  });
});
