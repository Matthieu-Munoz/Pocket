// The Pocket already has its 50 devices: the page says so in place of the
// code and opens the devices, where one can be removed; back from there it
// asks for a code again. And a code another device approves: the key, the
// first pull, then Home.
import {
  ApiError,
  KEYS_COPY as C,
  tooManyDevicesMessage,
} from "@pocket/shared";
import { createElement, type ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { WrongKeyError } from "../handover";

const world = vi.hoisted(() => ({
  pushed: [] as string[],
  asked: 0,
  polls: 0,
  full: true,
  /** The server answers for a code only then. */
  held: null as Promise<void> | null,
  notes: [] as unknown[],
  buttons: [] as { label: string; onPress(): void }[],
  focus: null as (() => void) | null,
  replaced: [] as string[],
  approved: false,
  start: async (): Promise<void> => {
    await new Promise((done) => setTimeout(done, 500));
  },
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({
  useFocusEffect: (fn: () => void) => {
    world.focus = fn;
  },
  router: {
    push: (to: string) => world.pushed.push(to),
    replace: (to: string) => world.replaced.push(to),
  },
  useLocalSearchParams: () => ({}),
}));
vi.mock("@/data/local-store", () => ({ useRelaySync: () => ({}) }));
vi.mock("@/ui/system/Button", () => ({
  Button: (p: { label: string; onPress(): void }) => {
    world.buttons.push(p);
    return null;
  },
}));
vi.mock("@/ui/account/SignOutButton", () => ({ SignOutButton: () => null }));
vi.mock("@/ui/plan/useOnline", () => ({ useOnline: () => true }));
vi.mock("@/ui/theme", () => ({ useTheme: () => ({ pocket: {} }) }));
vi.mock("../first-sync", () => ({ firstSyncShows: () => false }));
vi.mock("../parts", () => {
  const pass = (p: { children?: ReactNode; footer?: ReactNode }) => [
    p.children,
    p.footer,
  ];
  return {
    Appear: pass,
    PAGE_GAP: 16,
    FirstSyncProgress: () => null,
    Page: pass,
    Para: (p: { children: ReactNode }) => {
      world.notes.push(p.children);
      return null;
    },
    Note: (p: { text: ReactNode }) => {
      world.notes.push(p.text);
      return null;
    },
    QrImage: () => null,
  };
});
vi.mock("../services", () => ({
  openPhonePairing: async () => {
    world.asked++;
    await world.held;
    if (world.full)
      throw new ApiError(409, "conflict", tooManyDevicesMessage(50));
    return {
      qr: "http://localhost/appareil#v1:x",
      expiresAt: "2999-01-01T00:00:00.000Z",
    };
  },
  pollPhonePairing: async () => {
    world.polls++;
    return world.approved
      ? { status: "approved", handover: {} }
      : { status: "waiting" };
  },
  startWithHandover: () => world.start(),
}));

const { PairScreen } = await import("./PairScreen");
const { joinedWithWords } = await import("../joined");

it("a full Pocket: said, its devices a tap away, and a code once back", async () => {
  const root = await mount(createElement(PairScreen));
  const button = () => world.buttons.findLast((b) => b.label === "Appareils");
  expect(world.asked).toBe(1);
  expect(JSON.stringify(world.notes)).toContain("a déjà 50 appareils");
  world.full = false;
  await live(() => button()?.onPress());
  expect(world.pushed).toEqual(["/devices"]);
  await live(() => world.focus?.());
  expect(world.asked).toBe(2);
  await root.unmount();
});

it("joined with the 12 words over the page: its code is asked after no more, and another can be made", async () => {
  vi.useFakeTimers();
  const wait = () => live(() => vi.advanceTimersByTimeAsync(10_000));
  try {
    world.full = false;
    const root = await mount(createElement(PairScreen));
    await wait();
    expect(world.polls).toBeGreaterThan(0);
    world.buttons = [];
    await live(joinedWithWords);
    const polls = world.polls;
    await wait();
    await wait();
    expect(world.polls).toBe(polls);
    const asked = world.asked;
    const again = world.buttons.findLast((b) => b.label === C.newCode);
    await live(() => again?.onPress());
    expect(world.asked).toBe(asked + 1);
    await root.unmount();
  } finally {
    vi.useRealTimers();
  }
});

it("joined with the 12 words while its code is still loading: the code that comes late is never asked about", async () => {
  vi.useFakeTimers();
  let come = () => {};
  world.held = new Promise((done) => {
    come = done;
  });
  try {
    world.full = false;
    const root = await mount(createElement(PairScreen));
    world.buttons = [];
    const polls = world.polls;
    await live(joinedWithWords);
    await live(come);
    await live(() => vi.advanceTimersByTimeAsync(10_000));
    expect(world.polls).toBe(polls);
    expect(world.buttons.map((b) => b.label)).toContain(C.newCode);
    await root.unmount();
  } finally {
    world.held = null;
    vi.useRealTimers();
  }
});

it("a code approved: the key opens the budget, then Home; a key that isn't the budget's is told", async () => {
  vi.useFakeTimers();
  // Step by step: the page draws what it says in between.
  const wait = async () => {
    for (let i = 0; i < 100; i++)
      await live(() => vi.advanceTimersByTimeAsync(100));
  };
  try {
    world.full = false;
    world.approved = true;
    const root = await mount(createElement(PairScreen));
    await wait();
    expect(world.replaced).toEqual(["/"]);
    await root.unmount();

    world.replaced = [];
    world.buttons = [];
    world.start = async () => {
      await new Promise((done) => setTimeout(done, 500));
      throw new WrongKeyError();
    };
    const again = await mount(createElement(PairScreen));
    await wait();
    expect(world.replaced).toEqual([]);
    expect(world.buttons.map((b) => b.label)).toContain(C.newCode);
    await again.unmount();
  } finally {
    vi.useRealTimers();
  }
});
