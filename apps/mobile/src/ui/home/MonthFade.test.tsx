// A month fades in under Home's banner. Reanimated drops a move that comes
// to a view while its entering animation plays: the banner put its action
// under its headline just then, and the hero stayed where it was, over the
// action (one launch in twelve on the emulator).
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    FadeIn: { reduceMotion: () => "fade" },
    ReduceMotion: { Never: "never" },
  };
});

const { MonthFade } = await import("./MonthFade");

it("the view that fades isn't the one the banner moves", () => {
  const tree = render((<MonthFade>{null}</MonthFade>) as ReactNode);
  const fading = tree.nodes.find((n) => n.props.entering === "fade");
  if (!fading) throw new Error("nothing fades");
  const held = tree.parentOf(fading);
  expect(held.props.entering).toBeUndefined();
  // A view with no look is flattened away, its place given to the fading one.
  expect(held.props.collapsable).toBe(false);
});
