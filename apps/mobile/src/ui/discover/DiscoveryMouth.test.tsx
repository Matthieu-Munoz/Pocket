// The discovery slip on its screen (onboarding round, decision 12): when it
// comes, what takes it away, what TalkBack hears, and that one a day shows.
import {
  addDays,
  DISCOVERY_FROM,
  DISCOVERY_STORAGE_KEY,
  type DiscoveryScreen,
  HOME_COPY,
  type IsoDate,
} from "@pocket/shared";
import { type ReactNode, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, flatten } from "@/test/native-host";
import {
  drawn,
  focused,
  last,
  motionOff,
  named,
  press,
  timed,
} from "../objects/testing";

type Props = Record<string, unknown>;
const at = vi.hoisted(() => ({
  today: "2027-01-11",
  doneAt: "2027-01-10T09:00:00.000Z" as string | null,
  closed: true,
  focused: true,
  said: [] as { message: string; action?: { onPress: () => void } }[],
}));
vi.mock("react-native", () =>
  import("../objects/testing").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("react-native-svg", () =>
  import("../objects/testing").then((m) => m.svg),
);
vi.mock("expo-router", () => ({ useIsFocused: () => at.focused }));
vi.mock("@/data/today", () => ({ deviceToday: () => at.today }));
vi.mock("../home/store-data", () => ({
  useTodayBundle: (build: (state: unknown, today: string) => unknown) =>
    build(
      {
        all: (kind: string) => {
          if (kind === "settings") return [{ setupDoneAt: at.doneAt }];
          if (kind === "monthClose" && at.closed) return [{ reopenedAt: null }];
          return [];
        },
      },
      at.today,
    ),
}));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: String }));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: at.focused, chosen: at.focused }),
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => {
    const [api] = useState({
      show: (s: (typeof at.said)[number]) => at.said.push(s),
    });
    return api;
  },
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));
vi.mock("../system/Button", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    Button: ({ label, accessibilityLabel, ...props }: Props) => (
      <reactNative.Pressable
        {...props}
        accessibilityLabel={accessibilityLabel ?? label}
      />
    ),
  };
});
vi.mock("../system/InfoSheet", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    InfoSheet: (p: {
      title: string;
      onClose: () => void;
      children: (close: (then?: () => void) => void) => ReactNode;
    }) => (
      <reactNative.View testID="sheet" title={p.title} onClose={p.onClose}>
        {p.children((then) => (then ?? p.onClose)())}
      </reactNative.View>
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { DiscoveryMouth } = await import("./DiscoveryMouth");
const { DiscoverySeat } = await import("./DiscoverySeat");
const { forgetHeld, readDiscovery, changeDiscovery } = await import(
  "./device-record"
);
const { keepTried } = await import("./tried");
const { default: Storage } = await import("expo-sqlite/kv-store");

const figure = { current: "the figure" as never };
const open = vi.fn();
const mouth = (screen: DiscoveryScreen, more: Props = {}) => (
  <DiscoveryMouth
    screen={screen}
    colours={3}
    onOpen={open}
    figure={figure}
    {...more}
  />
);
/** What the last drawing says, in order. */
async function said(root: Awaited<ReturnType<typeof mount>>, node: ReactNode) {
  drawn.length = 0;
  await root.rerender(node);
  return drawn.map((d) => d.props.accessibilityLabel).filter(Boolean);
}
const settle = () => live(() => new Promise((r) => setTimeout(r, 0)));
const sheet = () => last((p) => p.testID === "sheet");

beforeEach(() => {
  at.today = "2027-01-11";
  at.doneAt = "2027-01-10T09:00:00.000Z";
  at.closed = true;
  at.focused = true;
  at.said = [];
  Storage.setItemSync(DISCOVERY_STORAGE_KEY, "{}");
  forgetHeld();
  open.mockClear();
  drawn.length = 0;
  focused.length = 0;
  timed.length = 0;
  motionOff.current = true;
  device.fontScale = 1;
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
});

const COLOUR = "Une couleur, une ligne, Touche la barre pour ne voir qu’elle.";

describe("when it comes", () => {
  it("says itself after its heading, kept as shown today", async () => {
    const root = await mount(mouth("activity"));
    expect(await said(root, mouth("activity"))).toEqual([
      "À faire, 1",
      COLOUR,
      "Compris, Une couleur, une ligne",
    ]);
    expect(named("À faire, 1").accessibilityRole).toBe("header");
    expect(readDiscovery().shown).toEqual({ colour: at.today });
    // It comes with its screen: nothing takes TalkBack from where it is.
    expect(focused).toEqual([]);
    await root.unmount();
  });

  it("one new slip a day: the next screen's waits for tomorrow", async () => {
    const first = await mount(mouth("activity"));
    await first.unmount();
    const other = await mount(mouth("reports"));
    expect(await said(other, mouth("reports"))).toEqual([]);
    at.today = "2027-01-12";
    expect(await said(other, mouth("reports"))).toContain(
      "Compris, Compare deux mois",
    );
    await other.unmount();
  });

  it("a Pocket set up before this release sees nothing, and nothing is kept", async () => {
    const before = addDays(DISCOVERY_FROM.slice(0, 10) as IsoDate, -1);
    at.doneAt = `${before}T12:00:00.000Z`;
    at.today = addDays(before, 2);
    for (const screen of ["activity", "upcoming", "reports"] as const) {
      const root = await mount(mouth(screen));
      expect(await said(root, mouth(screen))).toEqual([]);
      await root.unmount();
    }
    expect(readDiscovery().shown).toEqual({});
  });

  it("nothing before setup is done, nor after its thirty days", async () => {
    at.doneAt = null;
    const root = await mount(mouth("activity"));
    expect(await said(root, mouth("activity"))).toEqual([]);
    at.doneAt = "2027-01-10T09:00:00.000Z";
    at.today = "2027-02-09";
    expect(await said(root, mouth("activity"))).toEqual([]);
    await root.unmount();
  });

  it("a screen under another one isn't seen: it isn't kept as shown", async () => {
    at.focused = false;
    const root = await mount(mouth("activity"));
    expect(readDiscovery().shown).toEqual({});
    at.focused = true;
    await root.rerender(mouth("activity"));
    expect(readDiscovery().shown).toEqual({ colour: at.today });
    await root.unmount();
  });

  it("off, or with fewer than two colours, it stays away", async () => {
    const root = await mount(mouth("activity", { colours: 1 }));
    expect(await said(root, mouth("activity", { colours: 1 }))).toEqual([]);
    expect(await said(root, mouth("activity", { off: true }))).toEqual([]);
    expect(readDiscovery().shown).toEqual({});
    await root.unmount();
  });

  it("a gesture made before it was ever shown keeps it away", async () => {
    keepTried("colour");
    const root = await mount(mouth("activity"));
    expect(await said(root, mouth("activity"))).toEqual([]);
    await root.unmount();
  });

  it("is a tip's height, and its button goes under the words from 130 %", async () => {
    device.fontScale = 1.3;
    const root = await mount(mouth("activity"));
    const styles = drawn
      .filter((d) => d.type === "Animated.View")
      .map((d) => flatten(d.props.style as never));
    const slip = styles.findLast((s) => s.minHeight !== undefined);
    expect(slip).toMatchObject({ minHeight: 120, flexDirection: "column" });
    await root.unmount();
  });
});

describe("what takes it away", () => {
  it("_Compris_: for good, the figure then has the focus", async () => {
    const root = await mount(mouth("activity"));
    await live(() => press(named("Compris, Une couleur, une ligne")));
    await settle();
    expect(readDiscovery().away).toEqual(["colour"]);
    expect(await said(root, mouth("activity"))).toEqual([]);
    expect(focused).toEqual([["the figure", "focus"]]);
    expect(at.said).toEqual([]);
    await root.unmount();
    forgetHeld();
    const again = await mount(mouth("activity"));
    expect(await said(again, mouth("activity"))).toEqual([]);
    await again.unmount();
  });

  it("its own gesture: down behind the pocket, the focus left alone", async () => {
    motionOff.current = false;
    vi.useFakeTimers();
    const root = await mount(mouth("activity"));
    try {
      timed.length = 0;
      await live(() => keepTried("colour"));
      // Still there, on its way down by its own height.
      expect(timed).toContain(120);
      await live(() => vi.advanceTimersByTimeAsync(1000));
      expect(await said(root, mouth("activity"))).toEqual([]);
      expect(focused).toEqual([]);
      expect(readDiscovery().away).toEqual([]);
    } finally {
      await root.unmount();
      vi.useRealTimers();
    }
  });

  it("with animations removed it is simply gone", async () => {
    const root = await mount(mouth("activity"));
    timed.length = 0;
    await live(() => keepTried("colour"));
    expect(timed).toEqual([]);
    expect(await said(root, mouth("activity"))).toEqual([]);
    await root.unmount();
  });

  it("let go of by anything else, it doesn't play its departure", async () => {
    motionOff.current = false;
    const root = await mount(mouth("activity"));
    // Past what the test before did itself (`moment`).
    await new Promise((r) => setTimeout(r, 120));
    timed.length = 0;
    await root.rerender(mouth("activity", { off: true }));
    expect(timed).not.toContain(120);
    await root.unmount();
  });

  it("one that opens the thing itself stays until it is done", async () => {
    const root = await mount(mouth("upcoming"));
    const button = "Essayer, Et ton prochain projet\u202f?";
    await live(() => press(named(button)));
    await settle();
    expect(open).toHaveBeenCalledOnce();
    expect(await said(root, mouth("upcoming"))).toContain(button);
    await live(() => keepTried("project"));
    expect(await said(root, mouth("upcoming"))).toEqual([]);
    await root.unmount();
  });

  it("_Plus tard_, in its sheet, puts it away; _Annuler_ brings it back", async () => {
    const root = await mount(mouth("upcoming"));
    await live(() => press(named(/^Et ton prochain projet/)));
    expect(sheet().title).toBe("Et ton prochain projet\u202f?");
    await live(() => press(named("Plus tard")));
    await settle();
    expect(readDiscovery().away).toEqual(["project"]);
    expect(await said(root, mouth("upcoming"))).toEqual([]);
    const undo = at.said[0]?.action as { label: string; onPress: () => void };
    expect(undo.label).toBe(HOME_COPY.undo);
    await live(() => undo.onPress());
    expect(await said(root, mouth("upcoming"))).toContain("À faire, 1");
    await root.unmount();
  });

  it("its sheet closed without an answer leaves it", async () => {
    const root = await mount(mouth("upcoming"));
    await live(() => press(named(/^Et ton prochain projet/)));
    await live(() => (sheet().onClose as () => void)());
    await settle();
    expect(readDiscovery().away).toEqual([]);
    expect(await said(root, mouth("upcoming"))).toContain("À faire, 1");
    await root.unmount();
  });
});

it("where a pocket's own slip has just left, it waits for the next visit", async () => {
  const seat = (busy: boolean) => (
    <DiscoverySeat busy={busy}>{mouth("activity")}</DiscoverySeat>
  );
  const root = await mount(seat(true));
  expect(await said(root, seat(true))).toEqual([]);
  expect(await said(root, seat(false))).toEqual([]);
  expect(readDiscovery().shown).toEqual({});
  at.focused = false;
  await root.rerender(seat(false));
  at.focused = true;
  expect(await said(root, seat(false))).toContain("À faire, 1");
  await root.unmount();
});

it("a record changed elsewhere reaches a screen already open", async () => {
  const root = await mount(mouth("activity"));
  await live(() =>
    changeDiscovery((r) => ({ ...r, away: [...r.away, "colour"] })),
  );
  expect(await said(root, mouth("activity"))).toEqual([]);
  await root.unmount();
});
