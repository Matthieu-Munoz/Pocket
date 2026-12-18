// Step 4's boxes (setup.md § Step 4; audit S10): a group that already holds
// lines can't be unchecked and says why; every other box is enabled.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { render } from "@/test/native-host";

const setup = vi.hoisted(() => ({ data: null as unknown }));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../../plan/pocket-store", () => ({ localApi: {} }));
vi.mock("../../pocket/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../../plan/GroupEditorSheet", () => ({
  GroupEditorSheet: () => null,
}));
vi.mock("../../system/Button", () => ({ Button: () => null }));
vi.mock("../../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../../system/Checkbox", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Checkbox: (p: Record<string, unknown>) => (
      <View testID="box" {...p} trailing={undefined} />
    ),
  };
});
vi.mock("../frame", async () => {
  const { View } = await import("@/test/native-host");
  return {
    useSetup: () => ({ data: setup.data }),
    useSetupNav: () => ({ busy: null, advance: () => {}, errorBox: null }),
    StepLayout: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
    StepButtons: () => null,
  };
});

const { GroupsStep } = await import("./GroupsStep");

describe("setup step 4's boxes (S10)", () => {
  it("a group with lines is locked and says so; one without is enabled", () => {
    const data = applyQueue(bootstrapFixture(), emptyQueue());
    const [used] = data.groups;
    if (!used) throw new Error("no group");
    const lines = data.lines
      .slice(0, 2)
      .map((l) => ({ ...l, groupId: used.id }));
    setup.data = { ...data, lines };
    const boxes = render(<GroupsStep />).nodes.filter(
      (n) => n.props.testID === "box",
    );
    const locked = boxes.filter((b) => b.props.disabled);
    expect(locked.map((b) => b.props.label)).toEqual([used.name]);
    expect(locked[0]?.props.supportingText).toBe("Utilisé par 2 lignes");
    const free = boxes.filter((b) => !b.props.disabled);
    expect(free.length).toBeGreaterThan(0);
    for (const b of free) expect(b.props.supportingText).toBeUndefined();
  });
});
