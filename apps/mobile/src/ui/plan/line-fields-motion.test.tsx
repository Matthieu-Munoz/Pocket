// The line's fields in motion: what a choice brings opens under it and leaves
// with its last value (`plan.select.*`, `plan.toggle.*`), another frequency's
// field takes the last one's place, and _Plus d’options_ opens and scrolls
// into view (`plan.expand.*`).
import type { MonthKey } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, moves, phone, played, reset } from "@/test/motion-host";
import {
  ScreenScrollContext,
  SheetScrollContext,
} from "../system/screen-scroll";
import { LineFields } from "./LineFields";
import { emptyLineForm, type LineForm } from "./line-form";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
const field = vi.hoisted(() => async (of: string) => {
  const { View } = await import("react-native");
  return {
    [of]: (p: { label?: string; legend?: string }) => (
      <View testID={`${p.label ?? p.legend}`} {...{ given: p }} />
    ),
  };
});
vi.mock("./FieldAnchor", () => ({
  FieldAnchor: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/SelectField", () => field("SelectField"));
vi.mock("../system/RadioGroup", () => field("RadioGroup"));
vi.mock("../system/TextField", () => field("TextField"));
vi.mock("../system/AmountField", () => field("AmountField"));
vi.mock("../system/FieldRow", () => field("FieldRow"));
vi.mock("../system/Switch", () => field("Switch"));
vi.mock("../system/Button", () => field("Button"));
vi.mock("./LineIconField", () => field("LineIconField"));
vi.mock("../system/FieldFrame", async () => ({
  InlineFields: (await import("react")).createContext(false),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const DEC = "2026-12" as MonthKey;
const pots = exampleWorld.pots.map((p) => ({ ...p, balance: 0 }));
const line = (patch: Partial<LineForm>): LineForm => ({
  ...emptyLineForm({
    groupId: exampleIds.groups.logement,
    kind: "bill",
    startMonth: DEC,
  }),
  name: "Loyer",
  amount: 78000,
  ...patch,
});
type Props = Parameters<typeof LineFields>[0];
const editor: Props["editor"] = {
  amount: () => null,
  day: null,
  more: null,
  groupLabel: (g) => g.name,
  placeholder: "",
};
const sheet = (patch: Partial<LineForm>, props: Partial<Props> = {}) => (
  <LineFields
    order="new"
    form={line(patch)}
    update={() => {}}
    errors={{}}
    readOnly={false}
    groups={exampleWorld.groups}
    accounts={[]}
    pots={pots as never}
    current={DEC}
    moreOpen={false}
    onMoreOpen={() => {}}
    {...props}
  />
);

const given = (label: string) =>
  drawn.findLast((d) => d.props.testID === label)?.props.given as
    | Record<string, unknown>
    | undefined;
/** The same, in the frame on its way out. */
const leaving = (label: string) =>
  drawn.findLast((d) => d.leaving && d.props.testID === label)?.props.given as
    | Record<string, unknown>
    | undefined;
const frames = () =>
  drawn.filter((d) => d.type === "Animated.View").map((d) => d.props);
/** Every field and block drawn is laid out this tall. */
const layOutAll = (height: number) =>
  live(() => {
    for (const { type, props } of [...drawn])
      if (type === "View" && typeof props.onLayout === "function")
        props.onLayout({ nativeEvent: { layout: { height } } });
  });
const later = () => live(() => vi.advanceTimersByTime(1000));

beforeEach(() => {
  vi.useFakeTimers();
  reset();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

describe("LineFields in motion", () => {
  it("is still as it opens, whatever is set", async () => {
    const root = await mount(
      sheet(
        { frequency: "yearly", paidFromPotId: pots[0]?.id ?? null },
        { moreOpen: true },
      ),
    );
    expect(moves).toEqual([]);
    await root.unmount();
  });

  it("a frequency's field opens with the form's gap, and leaves with its value", async () => {
    const root = await mount(sheet({ frequency: "monthly" }));
    expect(given("Mois")).toBeUndefined();
    await root.rerender(sheet({ frequency: "yearly", yearMonth: 6 }));
    const opening = frames().find((f) =>
      JSON.stringify(f.style).includes('"marginBottom":-16'),
    );
    expect(opening).toBeDefined();
    await layOutAll(56);
    drawn.length = 0;
    await root.rerender(sheet({ frequency: "monthly", yearMonth: 1 }));
    // Out of reach, with June and not the form's new month.
    expect(leaving("Mois")?.value).toBe("6");
    drawn.length = 0;
    await later();
    await root.rerender(sheet({ frequency: "monthly" }));
    expect(given("Mois")).toBeUndefined();
    await root.unmount();
  });

  it("another frequency's field takes the place: a fade, no height", async () => {
    const root = await mount(sheet({ frequency: "yearly" }));
    await layOutAll(56);
    played();
    await root.rerender(sheet({ frequency: "every3" }));
    expect(given("Premier mois")).toBeDefined();
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    await root.unmount();
  });

  it("every 3 months to once keeps one month field, which holds the anchor", async () => {
    const root = await mount(sheet({ frequency: "every3" }));
    await layOutAll(56);
    played();
    await root.rerender(sheet({ frequency: "once", onceMonth: DEC }));
    expect(given("Mois")?.value).toBe(DEC);
    expect(played()).toEqual([]);
    await root.unmount();
  });

  it("the pot a new one is paid from opens already chosen, and leaves as it was", async () => {
    const root = await mount(sheet({ paidFromPotId: null }));
    const made = pots[0]?.id as string;
    await root.rerender(sheet({ paidFromPotId: made as never }));
    expect(given("Poche")?.value).toBe(made);
    await layOutAll(56);
    drawn.length = 0;
    await root.rerender(sheet({ paidFromPotId: null }));
    expect(leaving("Poche")?.value).toBe(made);
    await root.unmount();
  });

  it("reduced: only fades", async () => {
    phone.reduced = true;
    const root = await mount(sheet({ frequency: "monthly" }));
    await root.rerender(sheet({ frequency: "yearly" }));
    await layOutAll(56);
    expect(played()).toEqual([["spring", 1]]);
    await root.unmount();
  });
});

describe("_Plus d’options_ scrolls into view as it opens", () => {
  const at = (top: number, height: number) => ({
    measureInWindow: (
      done: (x: number, y: number, w: number, h: number) => void,
    ) => done(0, top, 0, height),
  });
  const open = async (props: Partial<Props> = {}) => {
    const scrollTo = vi.fn();
    const screen = {
      scrollY: { get: () => 100 },
      bottomPadding: null,
      scroller: { current: { ...at(0, 600), scrollTo } },
      bar: 0,
      setBar: () => {},
    } as never;
    const host = (more: boolean) => (
      <ScreenScrollContext value={screen}>
        {sheet({}, { order: "existing", editor, moreOpen: more, ...props })}
      </ScreenScrollContext>
    );
    const root = await mount(host(false));
    // The row that opens it, near the bottom.
    const row = drawn.findLast((d) => d.props.testID === "line-more")?.props;
    (row?.ref as { current: unknown }).current = at(500, 56);
    await root.rerender(host(true));
    await layOutAll(300);
    await root.unmount();
    return scrollTo;
  };

  it("smoothly, by what runs past the bottom", async () => {
    // 500 + 56 + 300 past 600 less 16.
    expect(await open()).toHaveBeenCalledExactlyOnceWith({
      y: 372,
      animated: true,
    });
  });

  it("at once when motion is reduced", async () => {
    phone.reduced = true;
    expect(await open()).toHaveBeenCalledExactlyOnceWith({
      y: 372,
      animated: false,
    });
  });

  it("in a sheet, the sheet does", async () => {
    const scrollTo = vi.fn();
    const scroll = {
      view: { current: { ...at(200, 500), scrollTo } },
      offset: { current: 20 },
      most: 500,
    } as never;
    const host = (more: boolean) => (
      <SheetScrollContext value={scroll}>
        {sheet({}, { moreOpen: more })}
      </SheetScrollContext>
    );
    const root = await mount(host(false));
    const row = drawn.findLast((d) => d.props.testID === "line-more")?.props;
    (row?.ref as { current: unknown }).current = at(600, 48);
    expect(given("Plus d’options")?.expanded).toBe(false);
    await root.rerender(host(true));
    expect(given("Plus d’options")?.expanded).toBe(true);
    await layOutAll(300);
    // 600 + 48 + 300 past 200 + 500 less 16.
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({
      y: 20 + 264,
      animated: true,
    });
    await root.unmount();
  });

  it("not when a refused save opened it: that scrolls to the field", async () => {
    expect(await open({ openedBySave: true })).not.toBeCalled();
  });

  it("a tap's still does while a field has an error", async () => {
    expect(await open({ errors: { name: "Donne un nom" } })).toBeCalledTimes(1);
  });
});
