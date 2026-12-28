// The discovery slips on the web (onboarding design § One slip, on its own
// screen): what a screen reads, stores and puts away. The rules themselves
// are the shared package's (discovery.test.ts there).
import {
  DISCOVERY_FROM,
  type DiscoveryKey,
  type IsoDate,
  type LocalState,
  TIPS,
} from "@pocket/shared";
import {
  type ExampleWorld,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const TODAY = "2026-12-30" as IsoDate;
let items: Map<string, string>;

beforeEach(() => {
  vi.resetModules();
  items = new Map();
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      localStorage: storage,
      sessionStorage: storage,
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const load = async () => ({
  ...(await import("./kit")),
  ...(await import("./gestures")),
  ...(await import("./device-record")),
  own: await import("@/ui/pocket/own-change"),
});

/** The example world, its setup done with this release, unless told. */
const state = (
  world: Partial<ExampleWorld> = {},
  setupDoneAt: string | null = DISCOVERY_FROM,
): LocalState =>
  stateFromWorld({
    ...exampleWorld,
    ...world,
    settings: { ...exampleWorld.settings, setupDoneAt },
  } as ExampleWorld);

const keyOf = (slip: { action: { slip: DiscoveryKey } } | null) =>
  slip?.action.slip ?? null;

describe("the slip a screen reads", () => {
  it("is null for a Pocket set up before this release, on every screen", async () => {
    const { slipOf } = await load();
    const before = state({}, exampleWorld.settings.setupDoneAt);
    for (const screen of [
      "home",
      "activity",
      "plan",
      "accounts",
      "upcoming",
      "reports",
    ] as const)
      expect(
        slipOf(before, { screen, today: TODAY, colours: 4 }),
        screen,
      ).toBeNull();
  });

  it("follows this browser's record: put away, and back with Annuler", async () => {
    const { slipOf, putAway, readDiscovery } = await load();
    const read = () => slipOf(state(), { screen: "upcoming", today: TODAY });
    expect(keyOf(read())).toBe("project");
    const undo = putAway("project");
    expect(readDiscovery().away).toEqual(["project"]);
    expect(read()).toBeNull();
    undo();
    expect(keyOf(read())).toBe("project");
  });

  it("never comes once its gesture was made, even before it was shown", async () => {
    const { slipOf, keepTried } = await load();
    keepTried("compare");
    keepTried("colour");
    expect(slipOf(state(), { screen: "reports", today: TODAY })).toBeNull();
    expect(
      slipOf(state(), { screen: "activity", today: TODAY, colours: 3 }),
    ).toBeNull();
  });

  it("Plan's waits for the second visit", async () => {
    const { slipOf, keepPlanVisit } = await load();
    const read = () => slipOf(state(), { screen: "plan", today: TODAY });
    keepPlanVisit();
    expect(read()).toBeNull();
    keepPlanVisit();
    expect(keyOf(read())).toBe("month");
  });

  it("says the mouse where there is one", async () => {
    const { slipOf } = await load();
    const at = { screen: "accounts", today: TODAY } as const;
    expect(slipOf(state(), at)?.detail).toContain("Fais glisser le doigt");
    expect(slipOf(state(), { ...at, mouse: true })?.detail).toContain(
      "Passe la souris",
    );
  });
});

describe("in a stack", () => {
  it("is last, and named only outside the count", async () => {
    const { slipOf, isNamed } = await load();
    const slip = slipOf(state({ transactions: [] }), {
      screen: "home",
      today: TODAY,
    });
    if (!slip) throw new Error("no slip on Home");
    expect(slip.action.slip).toBe("expense");
    const waiting = TIPS.map((id) => ({ ...slip, id }));
    expect(isNamed(waiting.slice(0, 2), slip)).toBe(true);
    expect(isNamed(waiting, slip)).toBe(false);
    expect(isNamed(waiting, null)).toBe(false);
  });
});

describe("a gesture, the moment it is made", () => {
  it("is the person's own change, once: the pocket glides for it", async () => {
    const { keepTried, own, readDiscovery } = await load();
    expect(own.ownChangeNow()).toBe(false);
    keepTried("day");
    expect(readDiscovery().tried).toEqual(["day"]);
    expect(own.ownChangeNow()).toBe(true);
    // Home's hero has nothing to roll for it.
    expect(own.takeOwnChange()).toBe(false);
  });

  it("already known, it changes nothing", async () => {
    items.set("pocket.discovery", '{"tried":["day"]}');
    const { keepTried, own } = await load();
    keepTried("day");
    expect(own.ownChangeNow()).toBe(false);
  });
});
