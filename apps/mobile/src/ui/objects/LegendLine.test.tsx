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

  it("keeps the swatch on the first line when the words get margins (FV-07)", () => {
    const tree = render(
      <LegendLine
        swatch="#FFE14D"
        style={{ color: "#fff", minHeight: 24, marginVertical: 8 }}
      >
        {key}
      </LegendLine>,
    );
    const room = tree.nodes.find((n) => n.props.testID === "legend-swatch");
    const row = tree.nodes.find((n) => n.id === room?.parent);
    const words = tree.nodes.find((n) => n.type === "Text");
    // The margins and the minimum height hold the row, so the swatch's room
    // and the first line start on the same y.
    expect(row?.style).toMatchObject({ minHeight: 24, marginVertical: 8 });
    expect(words?.style).toMatchObject({ color: "#fff" });
    expect(words?.style.marginVertical).toBeUndefined();
    expect(words?.style.minHeight).toBeUndefined();
  });

  it("draws no swatch without a colour", () => {
    const tree = render(<LegendLine swatch={null}>{key}</LegendLine>);
    expect(
      tree.nodes.find((n) => n.props.testID === "legend-swatch"),
    ).toBeUndefined();
  });
});
