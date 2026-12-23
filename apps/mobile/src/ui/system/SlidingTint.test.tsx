// M11: the fill under the chosen one slides to the next choice, whose own
// fill is then not drawn; reduced motion has the choices cross-fade theirs.
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, phone, played, reset } from "@/test/motion-host";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);

const { SlidingTint, useChosenBox } = await import("./SlidingTint");

const probe = { onBox: (_: string) => (_e: unknown) => {} };
function Group({ value }: { value: string }) {
  const { rect, onBox } = useChosenBox(value);
  probe.onBox = onBox as never;
  return <SlidingTint rect={rect} at={value} color="#fff" inset={4} />;
}
const layOut = (of: string, x: number, width: number) =>
  live(() =>
    probe.onBox(of)({
      nativeEvent: { layout: { x, y: 0, width, height: 48 } },
    }),
  );
const tints = () => drawn.filter((d) => d.props.testID === "sliding-tint");

beforeEach(reset);

it("still when laid out, then slides to the next choice", async () => {
  const root = await mount(<Group value="a" />);
  expect(tints()).toHaveLength(0);
  await layOut("a", 0, 100);
  await layOut("b", 100, 120);
  expect(tints().length).toBeGreaterThan(0);
  expect(played().every(([how]) => how === "set")).toBe(true);
  await root.rerender(<Group value="b" />);
  expect(played()).toEqual([
    ["spring", 100],
    ["spring", 0],
    ["spring", 120],
    ["spring", 40],
  ]);
  // Laid out again, it follows at once.
  await layOut("b", 90, 120);
  expect(played()[0]).toEqual(["set", 90]);
  await root.unmount();
});

it("reduced motion: none", async () => {
  phone.reduced = true;
  const root = await mount(<Group value="a" />);
  await layOut("a", 0, 100);
  expect(tints()).toHaveLength(0);
  await root.unmount();
});
