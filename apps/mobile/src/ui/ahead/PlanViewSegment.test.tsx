// Plan's _Lignes | À venir_ switch (plan.md § Android layout): a view switch
// under the screen's title _Plan_, so the group carries no name of its own:
// TalkBack said _Plan_ twice, the title then the group (ledger MF-1).
import { OUTLOOK_COPY } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

const seen = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({ router: { setParams: () => {} } }));
vi.mock("./view-switch", () => ({ noteViewSwitch: () => {} }));
vi.mock("./ahead-model", () => ({ AHEAD_COPY: { lines: "Lignes" } }));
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

  it("names À venir with the shared outlook title (wave V copy)", () => {
    render(<PlanViewSegment value="lines" />);
    const options = seen.props.options as { label: string }[];
    expect(options.map((o) => o.label)).toEqual(["Lignes", OUTLOOK_COPY.title]);
  });
});
