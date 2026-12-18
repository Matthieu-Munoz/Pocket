// A subscription row at large text (10-accessibility § Text size and zoom).
// The 7c walk at 200 %: _par an (2,50 € par mois)_ kept its one-line width
// and squeezed the schedule beside it into a column one letter wide (_T u s
// l e s a n s_). From 130 % (`stacksAt`) each has its own line.
// Wave 7g: the amount column is euros a month on every row, what is really
// paid leads the meta (_29,99 € par an_).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../pocket/MoneyText", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    MoneyText: ({ cents }: { cents: number }) => <Text>{String(cents)}</Text>,
    widenSeparators: (text: string) => text,
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SubscriptionRowItem } = await import("./SubscriptionRowItem");

const item = {
  group: null,
  row: {
    lineId: "l1",
    name: "Stockage en ligne",
    amount: "29,99 €",
    unit: "par an (2,50 € par mois)",
    monthly: 250,
    column: { cents: 250, unit: "par mois" },
    columnSegments: [{ kind: "frequency", text: "29,99 € par an" }],
    segments: [{ kind: "frequency", text: "Tous les ans" }],
    summary: "Tous les ans",
    usual: null,
    spoken: "Stockage en ligne",
  },
} as never;

describe("A subscription row", () => {
  beforeEach(() => {
    device.fontScale = 1;
  });

  const line = (fontScale: number) => {
    device.fontScale = fontScale;
    const tree = render(<SubscriptionRowItem item={item} onPress={() => {}} />);
    return tree.commonParent(
      tree.text("29,99 € par an"),
      tree.text("par mois"),
    );
  };

  it("compares in euros a month, the yearly payment in the meta", () => {
    const tree = render(<SubscriptionRowItem item={item} onPress={() => {}} />);
    expect(
      tree.nodes.filter((n) => n.type === "Text").map((n) => n.text),
    ).toEqual(["Stockage en ligne", "250", "29,99 € par an", "par mois"]);
  });

  it("keeps the schedule and the unit on one line at 100 %", () => {
    expect(line(1).style.flexDirection).toBe("row");
  });

  it("from 130 %, the unit follows its amount under the name, then the schedule", () => {
    // Under the schedule it read _29,99 € par an, en mars par mois_ (7g).
    device.fontScale = 1.3;
    const tree = render(<SubscriptionRowItem item={item} onPress={() => {}} />);
    expect(
      tree.nodes.filter((n) => n.type === "Text").map((n) => n.text),
    ).toEqual(["Stockage en ligne", "250", "par mois", "29,99 € par an"]);
    const amount = tree.commonParent(tree.text("250"), tree.text("par mois"));
    expect(amount.style.flexDirection).toBe("row");
    expect(line(1.3).style.flexDirection).not.toBe("row");
  });
});
