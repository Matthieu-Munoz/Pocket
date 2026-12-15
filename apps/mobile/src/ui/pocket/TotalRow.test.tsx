// The shared total row (audit X1, X2; wave 7g): _title.small_ and the amount
// in `amount.body` at weight 600, last in the row; from 130 % under the label.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { TotalRow } = await import("./TotalRow");
const { textStyle } = await import("../fonts");

const row = (kind: "planned" | "real" = "planned") => {
  const tree = render(<TotalRow label="Logement" cents={84800} kind={kind} />);
  const label = tree.text("Logement");
  const amount = tree.nodes.find((n) => n.text.startsWith("848"));
  if (!amount) throw new Error("no amount");
  return { tree, label, amount, parent: tree.commonParent(label, amount) };
};

describe("TotalRow", () => {
  beforeEach(() => {
    device.fontScale = 1;
  });

  it("is a title.small label and a heavier amount, the last thing in it", () => {
    const { tree, label, amount, parent } = row();
    expect(label.style.fontSize).toBe(textStyle("titleSmall").fontSize);
    expect(amount.style.fontFamily).toBe("PocketNum-PencilLarge");
    expect(row("real").amount.style.fontFamily).toBe("PocketNum-SemiBold");
    expect(parent.style.flexDirection).toBe("row");
    expect(tree.nodes.filter((n) => n.parent === parent.id).at(-1)?.id).toBe(
      amount.id,
    );
  });

  it("puts the amount under the label from 130 %", () => {
    device.fontScale = 1.3;
    expect(row().parent.style).toMatchObject({
      flexDirection: "column",
      alignItems: "flex-start",
    });
  });
});
