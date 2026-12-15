// A subscription row at large text (10-accessibility § Text size and zoom).
// The 7c walk at 200 %: _par an (2,50 € par mois)_ kept its one-line width
// and squeezed the schedule beside it into a column one letter wide (_T u s
// l e s a n s_). From 130 % (`stacksAt`) the unit goes under the schedule.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../plan/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../pocket/MoneyText", () => ({ MoneyText: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SubscriptionRowItem } = await import("./SubscriptionRowItem");

const item = {
  cents: 2999,
  group: null,
  row: {
    lineId: "l1",
    name: "Stockage en ligne",
    amount: "29,99 €",
    unit: "par an (2,50 € par mois)",
    monthly: 250,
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
      tree.text("Tous les ans"),
      tree.text("par an (2,50 € par mois)"),
    );
  };

  it("keeps the schedule and the unit on one line at 100 %", () => {
    expect(line(1).style.flexDirection).toBe("row");
  });

  it("puts the unit under the schedule from 130 %", () => {
    expect(line(1.3).style.flexDirection).toBe("column");
  });
});
