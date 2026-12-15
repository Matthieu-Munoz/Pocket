// Plan's _Lignes | À venir_ switch (plan.md § Android layout): a view switch
// under the screen's title _Plan_, so the group carries no name of its own:
// TalkBack said _Plan_ twice, the title then the group (ledger MF-1).
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

const seen = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({ router: { setParams: () => {} } }));
vi.mock("./view-switch", () => ({ noteViewSwitch: () => {} }));
vi.mock("./ahead-model", () => ({
  AHEAD_COPY: { lines: "Lignes", ahead: "À venir" },
}));
vi.mock("../system/SegmentedButtons", () => ({
  SegmentedButtons: (p: Record<string, unknown>) => {
    seen.props = p;
    return null;
  },
}));

const { PlanViewSegment } = await import("./PlanViewSegment");

describe("PlanViewSegment", () => {
  it("names no group: the title already says Plan", () => {
    render(<PlanViewSegment value="lines" />);
    expect(seen.props.label).toBeUndefined();
  });
});
