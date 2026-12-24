// `/plan/line/[id]`: what its address gives the editor.
import { expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";

const at = vi.hoisted(() => ({
  params: {} as Record<string, string>,
  props: {} as Record<string, unknown>,
}));
vi.mock("expo-router", () => ({ useLocalSearchParams: () => at.params }));
vi.mock("@/ui/plan/board-data", () => ({ KINDS: { bill: {} } }));
vi.mock("@/ui/plan/LineEditorScreen", () => ({
  LineEditorScreen: (p: Record<string, unknown>) => {
    at.props = p;
    return null;
  },
}));
const { default: LineRoute } = await import("@/app/plan/line/[id]");

it.each([
  ["2027-03", "2027-03"],
  ["2027-13", undefined],
  ["mars", undefined],
])("month=%s opens the editor on %s", async (month, expected) => {
  at.params = { id: "a", month };
  const root = await mount(<LineRoute />);
  expect(at.props).toMatchObject({ id: "a" });
  expect(at.props.month).toBe(expected);
  await root.unmount();
});
