// Activité's list in motion (the motion round, AS7, AS19): the headers a
// scroll view pins stay pinned with their day on its way out, and another
// filter's list comes from under the page's colour, the old one kept until
// it is there.
import type { ReactElement } from "react";
import { Text } from "react-native";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, phone, played, reset, shownTexts } from "@/test/motion-host";
import { flatten } from "@/test/native-host";
import { noteOwnChange } from "../own-change";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { useListFade } = await import("../system/list-fade");
const { useMovingRows } = await import("./list-motion");

let headers: number[] = [];
let count = 0;
function List({ scope, keys }: { scope: string; keys: string[] }) {
  const items: ReactElement[] = keys.map((k) => <Text key={k}>{k}</Text>);
  const list = useListFade({ scope, items });
  const moving = useMovingRows(list.scope, list.items);
  headers = moving.headers;
  count = moving.rows.length;
  return [list.cover, ...moving.rows];
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(1000);
  reset();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

it("finds the day and month headers, whatever the scope holds", async () => {
  const root = await mount(
    <List scope='["h-"]' keys={["m-2026-12-", "a", "h-2026-12-09", "b"]} />,
  );
  expect(headers).toEqual([0, 2]);
  await root.unmount();
});

it("a day's last row takes its header with it, pinned until it is gone", async () => {
  const root = await mount(
    <List scope="" keys={["h-2026-12-10", "a", "h-2026-12-09", "b"]} />,
  );
  // Laid out: only a row with a height has an exit.
  for (const { type, props } of [...drawn])
    if (type === "View" && typeof props.onLayout === "function")
      props.onLayout({ nativeEvent: { layout: { height: 56 } } });
  noteOwnChange();
  await root.rerender(<List scope="" keys={["h-2026-12-09", "b"]} />);
  expect([headers, count]).toEqual([[0, 2], 4]);
  await live(() => vi.advanceTimersByTime(1000));
  expect([headers, count]).toEqual([[0], 2]);
  await root.unmount();
});

/** The page's colour over the list. */
const sheet = () =>
  drawn.filter((d) => d.type === "Animated.View" && d.props.testID === "sheet");

it("another filter: its list is there at once, and comes from under the page's colour", async () => {
  const root = await mount(<List scope="" keys={["a", "b"]} />);
  expect(sheet()).toEqual([]);
  drawn.length = 0;
  await root.rerender(<List scope="income" keys={["c"]} />);
  // In the drawing that has the filter: until it shows, the old rows do.
  expect(count).toBe(1);
  expect(shownTexts().at(-1)).toBe("c");
  expect(flatten(sheet()[0]?.props.style).opacity).toBe(1);
  expect(sheet()[0]?.props.pointerEvents).toBe("none");
  expect(played()).toEqual([["spring", 0]]);
  await root.unmount();
});

it("each change after that fades in again, a redraw doesn't", async () => {
  const root = await mount(<List scope="" keys={["a"]} />);
  for (const scope of ["income", ""]) {
    await root.rerender(<List scope={scope} keys={["a"]} />);
    expect(played()).toEqual([["spring", 0]]);
    await root.rerender(<List scope={scope} keys={["a", "b"]} />);
    expect(played().filter(([, to]) => to === 0)).toEqual([]);
  }
  await root.unmount();
});
