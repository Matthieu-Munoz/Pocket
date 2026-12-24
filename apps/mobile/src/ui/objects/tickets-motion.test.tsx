// The only ticket and the block that says nothing is coming (motion round:
// `controls.row.remove`, `controls.row.add`, M5). The person's own change:
// the ticket leaves its strip, then strip and block trade places on one
// spring; _Annuler_ runs it back. A sync's, or reduced motion: one fade.
import { OBJECTS_COPY, type TicketsView } from "@pocket/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  drawn,
  leavingTexts,
  phone,
  played,
  reset,
  shownTexts,
} from "@/test/motion-host";
import { EXIT } from "../motion";
import { noteOwnChange } from "../own-change";

const screen = vi.hoisted(() => ({ focused: true, chosen: true }));
vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("react-native-svg", () => ({ default: () => null, Line: () => null }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ ...screen }),
}));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/Pressable", () => ({
  ScrollPress: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/RingPressable", async () => {
  const { View } = await import("react-native");
  return {
    RingPressable: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { Tickets } = await import("./Ticket");

const NOTHING = "Plus rien à venir avant le 4 janvier";
const ALL = OBJECTS_COPY.allMonths.replace("à venir", "à\u00a0venir");
const view = (...names: string[]) =>
  ({
    days: names.map((name) => ({
      day: name,
      number: "15",
      weekday: "mar.",
      month: null,
      tickets: [
        { id: name, name, icon: "bolt", color: "lilas", amount: "9 €" },
      ],
    })),
    nothing: names.length === 0 ? NOTHING : null,
  }) as unknown as TicketsView;
const noop = () => {};
const tickets = (...names: string[]) => (
  <Tickets view={view(...names)} onTicket={noop} onChoice={noop} onAll={noop} />
);

const SIZE = 90;
/** Every view that asks for its size has one. */
const layAll = () =>
  live(() => {
    for (const { type, props } of [...drawn])
      if (type === "View" && props.onLayout)
        (props.onLayout as (e: object) => void)({
          nativeEvent: { layout: { width: SIZE, height: SIZE } },
        });
  });
const wait = (ms: number) => live(() => vi.advanceTimersByTime(ms));
type Root = Awaited<ReturnType<typeof mount>>;
/** The person's own change; what is drawn is what came of it. */
const own = async (root: Root, ...names: string[]) => {
  played();
  noteOwnChange();
  drawn.length = 0;
  await root.rerender(tickets(...names));
};
/** What is drawn now, and what of it is on its way out. */
const now = async (root: Root, ...names: string[]) => {
  // The words are kept until `reset`, which would also forget the phone.
  const { reduced } = phone;
  reset();
  phone.reduced = reduced;
  await root.rerender(tickets(...names));
  const leaving = leavingTexts();
  // Both have _Voir les mois à venir_: taken out one for one.
  const stays = shownTexts();
  for (const words of leaving) stays.splice(stays.indexOf(words), 1);
  return { stays, leaving };
};
const start = async (...names: string[]) => {
  const root = await mount(tickets(...names));
  await layAll();
  return root;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(1000);
  reset();
  Object.assign(screen, { focused: true, chosen: true });
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

describe("the only ticket and the empty block", () => {
  it("rest on arrival, and on a redraw", async () => {
    for (const names of [[], ["Loyer"]]) {
      const root = await start(...names);
      await root.rerender(tickets(...names));
      expect(played()).toEqual([]);
      await root.unmount();
    }
  });

  it("the person's: the ticket leaves its strip, then the two trade heights", async () => {
    const root = await start("Loyer");
    await own(root);
    expect(shownTexts()).not.toContain(NOTHING);
    expect(played().filter(([how]) => how !== "set")).toEqual([
      ["timing", 0],
      ["timing", 0, 75],
    ]);
    await wait(EXIT.duration);
    await layAll();
    // The strip's height goes to 0 as the block's opens: one spring each way.
    const swap = played();
    expect(swap).toContainEqual(["spring", 0]);
    expect(swap).toContainEqual(["spring", SIZE]);
    expect(swap.every(([how]) => how !== "timing")).toBe(true);
    const mid = await now(root);
    expect(mid.stays).toEqual([NOTHING, ALL]);
    expect(mid.leaving).toEqual([ALL]);
    await wait(1000);
    expect(await now(root)).toEqual({ stays: [NOTHING, ALL], leaving: [] });
    await root.unmount();
  });

  it("Annuler runs it back: the strip opens with its ticket", async () => {
    const root = await start();
    await own(root, "Loyer");
    // Closing before the strip has its size, it would pull up what is under.
    expect(played().filter(([how]) => how !== "set")).toEqual([]);
    expect(shownTexts()).not.toContain("null");
    await layAll();
    const back = played();
    expect(back).toContainEqual(["spring", 0]);
    expect(back).toContainEqual(["spring", SIZE]);
    const mid = await now(root, "Loyer");
    expect(mid.stays).toContain("Loyer");
    expect(mid.leaving).toContain(NOTHING);
    await wait(1000);
    expect((await now(root, "Loyer")).leaving).toEqual([]);
    await root.unmount();
  });

  it("Annuler while the ticket leaves turns it round: no block", async () => {
    const root = await start("Loyer");
    await own(root);
    await wait(60);
    await own(root, "Loyer");
    await wait(1000);
    expect(shownTexts()).not.toContain(NOTHING);
    expect(await now(root, "Loyer")).toMatchObject({ leaving: [] });
    await root.unmount();
  });

  it("Annuler as they trade places turns both round", async () => {
    const root = await start("Loyer");
    await own(root);
    await wait(EXIT.duration);
    await layAll();
    await own(root, "Loyer");
    await layAll();
    const back = played();
    expect(back).toContainEqual(["spring", 0]);
    expect(back).toContainEqual(["spring", SIZE]);
    await wait(1000);
    const end = await now(root, "Loyer");
    expect(end.leaving).toEqual([]);
    expect(end.stays).toContain("Loyer");
    expect(end.stays).not.toContain(NOTHING);
    await root.unmount();
  });

  it("a sync's, or reduced motion: one fade, the layout at once", async () => {
    for (const reduced of [false, true]) {
      const root = await start("Loyer");
      phone.reduced = reduced;
      if (reduced) noteOwnChange();
      await root.rerender(tickets());
      await layAll();
      expect(played()).toEqual([
        ["spring", 0],
        ["spring", 1],
      ]);
      const mid = await now(root);
      expect(mid.stays).toEqual([NOTHING, ALL]);
      expect(mid.leaving).toContain("Loyer");
      await wait(1000);
      expect((await now(root)).leaving).toEqual([]);
      await root.unmount();
    }
  });

  it("changed out of sight, it is at rest on coming back", async () => {
    for (const chosen of [true, false]) {
      const root = await start("Loyer");
      Object.assign(screen, { focused: false, chosen });
      await own(root);
      await layAll();
      Object.assign(screen, { focused: true, chosen: true });
      expect(await now(root)).toEqual({ stays: [NOTHING, ALL], leaving: [] });
      await layAll();
      expect(played()).toEqual([]);
      await root.unmount();
    }
  });
});
