// The mouth closing on its last slip: the page starts from where it is. The
// first frame once drew it already closed, then open again (seen on the
// emulator, 23 December: Comptes' _C'est fait_).
import { Text } from "react-native";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, lastDrawn, played, reset } from "@/test/motion-host";
import { flatten } from "@/test/native-host";
import { Mouth } from "./Mouth";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);

beforeEach(reset);

const mouth = (closing: boolean) => (
  <Mouth closing={closing}>{closing ? null : <Text>Voyage</Text>}</Mouth>
);
async function opened(height: number) {
  const root = await mount(mouth(false));
  const { onLayout } = lastDrawn((_, type) => type === "Animated.View");
  await live(() =>
    (onLayout as (e: unknown) => void)({ nativeEvent: { layout: { height } } }),
  );
  drawn.length = 0;
  played();
  return root;
}

it("closing, its first frame still has the slip's room", async () => {
  const root = await opened(90);
  await root.rerender(mouth(true));
  const first = drawn.map((d) => flatten(d.props.style));
  // Its own height isn't the animation's yet; what it holds is as tall.
  expect(first[0]?.height).toBe("auto");
  expect(first[1]?.height).toBe(90);
  expect(played()).toEqual([
    ["set", 90],
    ["spring", 0],
  ]);
  // Nor does it open again as it goes.
  await root.unmount();
  expect(played()).toEqual([]);
});

it("a slip back as it closes has its own height again", async () => {
  const root = await opened(90);
  await root.rerender(mouth(true));
  await root.rerender(mouth(false));
  await root.rerender(mouth(false));
  const { style } = lastDrawn((_, type) => type === "Animated.View");
  expect(style.height).toBe("auto");
  await root.unmount();
});
