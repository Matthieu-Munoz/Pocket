import { motion } from "@pocket/tokens";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  animatedView,
  drawn,
  layOut,
  moves,
  phone,
  played,
  reset,
  shownTexts,
} from "@/test/motion-host";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));

const { Reveal } = await import("./Reveal");

/** An error line, as a form gives it: no words once it is gone. */
const line = (words: string | null, gap?: number) => (
  <Reveal open={words !== null} gap={gap}>
    {words ? <Text>{words}</Text> : null}
  </Reveal>
);
const texts = () => drawn.filter((d) => d.type === "Animated.View").length;

beforeEach(() => {
  reset();
  vi.useFakeTimers();
});
afterEach(() => void vi.useRealTimers());

describe("Reveal", () => {
  it("drawn open is at its place, in the flow, with no motion", async () => {
    const root = await mount(line("Montant requis"));
    await layOut(20);
    expect(moves).toEqual([]);
    expect(animatedView().style).toEqual({ opacity: 1 });
    await root.unmount();
  });

  it("opens to the content's height and fades in", async () => {
    const root = await mount(line(null));
    expect(texts()).toBe(0);
    await root.rerender(line("Montant requis"));
    expect(animatedView().style).toMatchObject({ height: 0, opacity: 0 });
    await layOut(20);
    expect(moves.map((m) => [m.how, m.to, m.config.stiffness])).toEqual([
      ["set", 20, undefined],
      ["spring", 20, motion.standard.spatialDefault.stiffness],
      ["spring", 1, motion.standard.effectsDefault.stiffness],
    ]);
    await root.unmount();
  });

  it("clips while it opens, and no more once it has", async () => {
    const root = await mount(line(null));
    await root.rerender(line("Montant requis"));
    await layOut(20);
    expect(animatedView().style.overflow).toBe("hidden");
    await live(() =>
      vi.advanceTimersByTime(motion.webStandard.spatialDefault.duration),
    );
    expect(animatedView().style.overflow).toBeUndefined();
    await root.rerender(line(null));
    expect(animatedView().style.overflow).toBe("hidden");
    await root.unmount();
  });

  it("leaves within 150 ms, its words kept, inert and out of TalkBack", async () => {
    const root = await mount(line("Montant requis"));
    await layOut(20);
    await root.rerender(line(null));
    expect(
      moves
        .filter((m) => m.how === "timing")
        .map((m) => [m.to, m.config.duration]),
    ).toEqual([
      [0, 150],
      [0, 150],
    ]);
    const frame = animatedView();
    expect(frame.pointerEvents).toBe("none");
    expect(frame.importantForAccessibility).toBe("no-hide-descendants");
    expect(shownTexts().at(-1)).toBe("Montant requis");
    drawn.length = 0;
    await live(() => vi.advanceTimersByTime(150));
    expect(texts()).toBe(0);
    await root.unmount();
  });

  it("asked back on its way out, it turns round and stays", async () => {
    const root = await mount(line("Montant requis"));
    await layOut(20);
    await root.rerender(line(null));
    played();
    await root.rerender(line("Montant requis"));
    expect(played()).toEqual([
      ["set", 20],
      ["spring", 20],
      ["spring", 1],
    ]);
    await live(() => vi.advanceTimersByTime(1000));
    expect(animatedView().pointerEvents).toBe("auto");
    await root.unmount();
  });

  it("reduced: only a fade, both ways, that Remove animations keeps", async () => {
    phone.reduced = true;
    const root = await mount(line(null));
    await root.rerender(line("Montant requis"));
    await layOut(20);
    expect(animatedView().style.height).toBeUndefined();
    await root.rerender(line(null));
    expect(moves.map((m) => [m.to, m.config.reduceMotion])).toEqual([
      [1, "never"],
      [0, "never"],
    ]);
    await root.unmount();
  });

  it("takes its parent's gap with it", async () => {
    const root = await mount(line(null, 8));
    await root.rerender(line("Montant requis", 8));
    expect(animatedView().style.marginBottom).toBe(-8);
    await layOut(20);
    await root.rerender(line("Montant requis", 8));
    expect(animatedView().style.marginBottom).toBeCloseTo(0);
    await root.unmount();
  });
});
