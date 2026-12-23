import { motion } from "@pocket/tokens";
import { beforeEach, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import { drawn, moves, phone, reset } from "@/test/motion-host";
import { flatten } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("./Icon", () => ({ Icon: () => null }));

const { Chevron } = await import("./Chevron");
const faces = () =>
  drawn
    .filter((d) => d.type === "Animated.View")
    .slice(-2)
    .map((d) => flatten(d.props.style));

beforeEach(reset);

it("drawn open, it is already turned", async () => {
  const root = await mount(<Chevron open color="black" />);
  expect(faces()[0]).toMatchObject({
    transform: [{ rotate: "180deg" }],
    opacity: 1,
  });
  await root.unmount();
});

it("turns 180° on the fast spring", async () => {
  const root = await mount(<Chevron open={false} color="black" />);
  await root.rerender(<Chevron open color="black" />);
  const move = moves.at(-1);
  expect(move?.to).toBe(1);
  expect(move?.config.stiffness).toBe(motion.expressive.spatialFast.stiffness);
  expect(move?.config.reduceMotion).toBeUndefined();
  await root.unmount();
});

it("reduced: cross-fades to expand_less, without the turn", async () => {
  phone.reduced = true;
  const root = await mount(<Chevron open={false} color="black" />);
  await root.rerender(<Chevron open color="black" />);
  expect(moves.at(-1)?.config.reduceMotion).toBe("never");
  await root.rerender(<Chevron open color="black" />);
  expect(faces()).toMatchObject([
    { transform: [{ rotate: "0deg" }], opacity: 0 },
    { opacity: 1 },
  ]);
  await root.unmount();
});
