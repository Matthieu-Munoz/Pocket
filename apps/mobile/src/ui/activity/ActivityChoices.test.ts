// Every tile that draws a line shows the line's own icon (D14.6, `lineIcon`):
// the line choices of the transaction editor and of search included.
import type { Group, Id, Line } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/RingPressable", () => ({ RingPressable: () => null }));
vi.mock("../system/SelectedLayer", () => ({ SelectedLayer: () => null }));
vi.mock("../theme", () => ({ useTheme: () => ({}) }));

const { lineItems } = await import("./ActivityChoices");

const home = { id: "g1", icon: "home", color: "blue" } as unknown as Group;
const line = (id: string, icon: string | null) =>
  ({
    id,
    name: id,
    groupId: "g1",
    kind: "spending",
    archivedAt: null,
    icon,
  }) as unknown as Line;

describe("lineItems", () => {
  it("carries a line's own icon, else its group's", () => {
    const items = lineItems([line("loyer", "bolt"), line("eau", null)], {
      groups: new Map([["g1" as Id, home]]),
    } as never);
    expect(items.map((i) => i.group?.icon)).toEqual(["bolt", "home"]);
    expect(items[0]?.group?.color).toBe("blue");
  });
});
