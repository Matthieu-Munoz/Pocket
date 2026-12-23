// The amounts of setup's nested rows changing (M4): the person's own change
// moves on its mark, one a sync brings only fades; still on arrival.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, moves, phone, played, reset } from "@/test/motion-host";
import { noteOwnChange } from "../own-change";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("react-native-svg", () => ({ default: () => null, Rect: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/PocketShape", () => ({ PocketShape: () => null }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
const { PotRowItem, UnassignedRowItem } = await import("./parts");

const rows = (balance: string) =>
  [
    [
      "a pot",
      <PotRowItem
        key="pot"
        item={
          {
            avatar: { kind: "pot", icon: "savings", color: null },
            view: { name: "Voyage", balance },
            spoken: `Poche Voyage, ${balance}`,
          } as never
        }
        onPress={() => {}}
      />,
    ],
    [
      "Sans poche",
      <UnassignedRowItem
        key="loose"
        row={{ label: "Sans poche", balance, spoken: `Sans poche, ${balance}` }}
      />,
    ],
  ] as const;
const cases = rows("100,00 €").map(([name, from], i) => ({
  name,
  from,
  to: rows("250,00 €")[i]?.[1] as typeof from,
}));
const marks = () => drawn.filter((d) => d.props.testID === "amount-mark");

beforeEach(() => {
  reset();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

it.each(cases)(
  "$name: a sync's amount fades in place",
  async ({ from, to }) => {
    const root = await mount(from);
    await root.rerender(from);
    expect(moves).toEqual([]);
    await root.rerender(to);
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    expect(marks()).toEqual([]);
    await root.unmount();
  },
);

it.each(cases)("$name: the person's own moves", async ({ from, to }) => {
  const root = await mount(from);
  noteOwnChange();
  await root.rerender(to);
  expect(marks().length).toBeGreaterThan(0);
  await live(() => vi.advanceTimersByTime(1000));
  await root.unmount();
});
