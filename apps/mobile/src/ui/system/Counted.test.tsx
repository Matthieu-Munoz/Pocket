// A headline figure counts after the person's own change and is the new one
// at once after a sync, or with reduced motion.
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const local = vi.hoisted(() => ({ reduced: false }));

vi.mock("react-native", () =>
  import("../objects/testing").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("./screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
}));
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => local.reduced,
}));

vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { Counted } = await import("./Counted");

globalThis.requestAnimationFrame ??= ((cb: () => void) =>
  setTimeout(cb, 16)) as unknown as typeof requestAnimationFrame;
globalThis.cancelAnimationFrame ??= ((id: number) =>
  clearTimeout(id)) as unknown as typeof cancelAnimationFrame;

/** Every amount painted from 100,00 € to 200,00 €, to the end of a count. */
async function painted(counts: boolean) {
  const seen: number[] = [];
  const figure = (cents: number) => (
    <Counted cents={cents} counts={counts}>
      {(shown) => {
        seen.push(shown);
        return null;
      }}
    </Counted>
  );
  const root = await mount(figure(10000));
  await root.rerender(figure(20000));
  // In steps: what is set during one `live` is only painted at its end.
  for (let i = 0; i < 12; i++)
    await live(() => new Promise((r) => setTimeout(r, 50)));
  await root.unmount();
  return seen;
}
const between = (seen: number[]) => seen.filter((n) => n > 10000 && n < 20000);

it("counts to the new amount after the person's own change", async () => {
  local.reduced = false;
  const seen = await painted(true);
  expect(between(seen).length).toBeGreaterThan(0);
  expect(seen.at(-1)).toBe(20000);
});

it("never shows an amount in between after a sync, or reduced", async () => {
  local.reduced = false;
  const synced = await painted(false);
  expect(between(synced)).toEqual([]);
  expect(synced.at(-1)).toBe(20000);
  local.reduced = true;
  const reduced = await painted(true);
  expect(between(reduced)).toEqual([]);
  expect(reduced.at(-1)).toBe(20000);
});
