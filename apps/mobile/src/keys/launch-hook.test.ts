// The launch hook itself (not only launchAction's rule): while key work runs
// on this phone (a rotation from Appareils or resumed, a key that came by
// pairing moving the store), its phase and saved step change under it, and
// it redirects nowhere until the work ends.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async () => (await import("./test-hooks")).hooks);

const world = vi.hoisted(() => ({
  phase: "ready" as string,
  pathname: "/devices",
  relayError: null as string | null,
  saved: null as null | { step: string },
  migration: "no" as "begun" | "due" | "no",
  stale: false,
  replace: [] as string[],
  resumed: [] as unknown[],
  firstEnvelope: null as null | "pending" | "refused",
  wordsResumed: 0,
  settled: 0,
  offline: false,
  /** The stale check's failures left. */
  checkFails: 0,
  checks: 0,
  /** The light question: has the Pocket another key? */
  asked: 0,
  passed: false,
  askFails: false,
  /** The saved change's new words aren't noted yet. */
  wordsWait: false,
  synced: null as string | null,
  online: true,
  /** New words noted here aren't surely in place. */
  notedWait: null as null | "unchanged" | "unsure",
  /** What a resumed rotation ends with; null: it goes on. */
  ends: null as null | Error,
}));

const appState = vi.hoisted(() => ({
  listeners: new Set<(state: string) => void>(),
}));
vi.mock("react-native", () => ({
  AppState: {
    addEventListener: (_: "change", listener: (state: string) => void) => {
      appState.listeners.add(listener);
      return { remove: () => appState.listeners.delete(listener) };
    },
  },
}));

vi.mock("expo-router", () => ({
  router: { replace: (to: string) => world.replace.push(to) },
  usePathname: () => world.pathname,
}));
vi.mock("@/data/local-store", () => ({
  useLocalPhase: () => ({ phase: world.phase }),
  useRelaySync: () => ({
    error: world.relayError,
    lastSyncedAt: world.synced,
  }),
  useFirstEnvelope: () => world.firstEnvelope,
}));
vi.mock("@/ui/plan/useOnline", () => ({ useOnline: () => world.online }));
vi.mock("./services", async () => {
  const { keyWork } = await import("./key-work");
  return {
    keyWork,
    settleRotation: async () => {
      world.settled++;
      if (world.offline) throw new Error("offline");
      return world.saved;
    },
    migrationState: async () => world.migration,
    changeWaitsForWords: async () => world.wordsWait,
    wordsWait: async () => world.notedWait,
    phoneKeyIsStale: async () => {
      world.checks++;
      if (world.checkFails-- > 0) throw new Error("offline");
      return world.stale;
    },
    keyMoved: async () => {
      world.asked++;
      if (world.askFails) throw new Error("offline");
      return world.passed;
    },
    resumePhoneWords: async () => {
      world.wordsResumed++;
    },
    rotateFromPhone: (...args: unknown[]) => {
      world.resumed.push(args);
      const { ends } = world;
      // Key work, as the real one; a change another key passed is put aside.
      if (ends instanceof RotationRefusedError) world.saved = null;
      return ends
        ? keyWork.run(() => Promise.reject(ends))
        : new Promise(() => {});
    },
  };
});

const { renderHook: render } = await import("./test-hooks");
const { keyWork } = await import("./key-work");
const { RotationRefusedError } = await import("./rotation-refused");
const { WordsToNoteError } = await import("./rotation-words");
const { useKeysRedirect } = await import("./launch-hook");

beforeEach(() => {
  // Earlier tests' hooks are never unmounted: their listeners go here.
  appState.listeners.clear();
  Object.assign(world, {
    phase: "ready",
    pathname: "/devices",
    relayError: null,
    saved: null,
    migration: "no",
    stale: false,
    replace: [],
    resumed: [],
    firstEnvelope: null,
    wordsResumed: 0,
    settled: 0,
    offline: false,
    checkFails: 0,
    checks: 0,
    asked: 0,
    passed: false,
    askFails: false,
    wordsWait: false,
    synced: null,
    online: true,
    notedWait: null,
    ends: null,
  });
});

/** The hooks of a test leave with it: key work tells every one of them. */
const mounted: ReturnType<typeof render>[] = [];
const renderHook: typeof render = (hook) => {
  const one = render(hook);
  mounted.push(one);
  return one;
};
afterEach(() => {
  for (const hook of mounted.splice(0)) hook.unmount();
});

describe("useKeysRedirect", () => {
  it("sends nowhere while a rotation runs from Appareils: not at the wipe, not on a refused push", async () => {
    const hook = renderHook(() => useKeysRedirect(true));
    await hook.settle();
    expect(world.replace).toEqual([]);

    // _Il a été perdu ou volé_: the rotation saves its steps as it goes.
    let finish = () => {};
    const run = keyWork.run(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    world.saved = { step: "upload" };
    await hook.settle();

    // The switch wipes the store: the phase goes to noKey at once.
    world.saved = { step: "switch" };
    world.phase = "noKey";
    hook.rerender();
    await hook.settle();
    expect(world.replace).toEqual([]);

    // The store opens again under the new key while a push made between the
    // commit and the switch comes back refused as epoch_stale.
    world.phase = "ready";
    world.relayError = "epoch_stale";
    world.stale = true;
    hook.rerender();
    await hook.settle();
    expect(world.replace).toEqual([]);

    // Done: the phone holds the new epoch, and the saved step read during
    // the work (the switch) is gone: nothing resumes a finished rotation.
    world.saved = null;
    world.stale = false;
    finish();
    await run;
    await hook.settle();
    expect(world.replace).toEqual([]);
    expect(world.resumed).toEqual([]);
    hook.unmount();
  });

  it("tries the stale-key check again, further apart, until the relay has answered", async () => {
    vi.useFakeTimers();
    world.stale = true;
    world.checkFails = 2;
    const hook = renderHook(() => useKeysRedirect(true));
    await vi.advanceTimersByTimeAsync(0);
    expect(world.checks).toBe(1);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(world.checks).toBe(2);
    expect(world.replace).toEqual([]);
    await vi.advanceTimersByTimeAsync(14_000);
    expect(world.checks).toBe(2);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(world.replace).toEqual(["/pair"]);
    // Answered: not asked again.
    await vi.advanceTimersByTimeAsync(600_000);
    expect(world.checks).toBe(3);
    hook.unmount();
    vi.useRealTimers();
  });

  it("still sends a phone with no key to the first run, and a stale one to pairing", async () => {
    world.phase = "noKey";
    world.pathname = "/";
    const first = renderHook(() => useKeysRedirect(true));
    await first.settle();
    expect(world.replace).toEqual(["/first-run"]);
    first.unmount();

    world.replace = [];
    world.phase = "ready";
    world.stale = true;
    const stale = renderHook(() => useKeysRedirect(true));
    await stale.settle();
    expect(world.replace).toEqual(["/pair"]);
    stale.unmount();
  });

  it("redirects once the work ends, when the phone's key is then stale", async () => {
    let finish = () => {};
    const run = keyWork.run(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    world.stale = true;
    const hook = renderHook(() => useKeysRedirect(true));
    await hook.settle();
    expect(world.replace).toEqual([]);
    finish();
    await run;
    await hook.settle();
    expect(world.replace).toEqual(["/pair"]);
    hook.unmount();
  });

  // Signed in from the sign-in screen: the gate's routes change and the
  // screen leaves (back, or Home) once the sign-in resolves. A redirect made
  // meanwhile is undone by that leave (the phone stayed on an empty Home), or
  // lands while the navigator's routes change (ROUTE_NAMES_CHANGED not
  // handled). The keys wait for the screen to have gone, then redirect.
  it("waits for the sign-in screen to leave, then sends a phone with no key to the first run", async () => {
    world.phase = "noKey";
    world.pathname = "/sign-in";
    const hook = renderHook(() => useKeysRedirect(true));
    await hook.settle();
    expect(world.replace).toEqual([]);
    world.pathname = "/";
    hook.rerender();
    await hook.settle();
    expect(world.replace).toEqual(["/first-run"]);
    hook.unmount();
  });

  // Plan, Comptes, Home and the other screens show a skeleton while the
  // store has no data (pocket-store.ts, home/store-data.ts): with no key or
  // the key gone, that would last for ever. The redirect takes these phases
  // out wherever the phone opened, a deep link included.
  it.each([
    ["noKey", "/plan", "/first-run"],
    ["noKey", "/transaction/abc", "/first-run"],
    ["keyMissing", "/plan", "/pair?etat=cle"],
    ["keyMissing", "/accounts/abc", "/pair?etat=cle"],
  ])("%s opened on %s by a link: sent to %s", async (phase, path, to) => {
    world.phase = phase;
    world.pathname = path;
    const hook = renderHook(() => useKeysRedirect(true));
    await hook.settle();
    expect(world.replace).toEqual([to]);
    hook.unmount();
  });

  it("the restore opened with the key gone: it stays, through its own key work; left, the phone pairs", async () => {
    world.phase = "keyMissing";
    world.pathname = "/restore";
    const hook = renderHook(() => useKeysRedirect(true));
    await hook.settle();
    await keyWork.run(async () => {}).catch(() => {});
    await hook.settle();
    expect(world.replace).toEqual([]);
    world.pathname = "/";
    hook.rerender();
    await hook.settle();
    expect(world.replace).toEqual(["/pair?etat=cle"]);
    hook.unmount();
  });

  it("a link opened signed out: once signed in and on the linked screen, a phone with its key gone goes to the restore", async () => {
    world.phase = "keyMissing";
    world.pathname = "/sign-in";
    let signedIn = false;
    const hook = renderHook(() => useKeysRedirect(signedIn));
    await hook.settle();
    expect(world.replace).toEqual([]);
    signedIn = true;
    world.pathname = "/plan";
    hook.rerender();
    await hook.settle();
    expect(world.replace).toEqual(["/pair?etat=cle"]);
    hook.unmount();
  });

  it("a new Pocket's envelope not sent: back to the first run; refused: pairing", async () => {
    world.pathname = "/";
    world.firstEnvelope = "pending";
    const hook = renderHook(() => useKeysRedirect(true));
    await hook.settle();
    expect(world.replace).toEqual(["/first-run"]);

    world.firstEnvelope = "refused";
    world.pathname = "/first-run";
    hook.rerender();
    await hook.settle();
    expect(world.replace).toEqual(["/first-run", "/pair"]);
  });

  it("the store open: new words whose envelope didn't land go up again, then the stale check", async () => {
    world.pathname = "/";
    world.stale = true;
    const hook = renderHook(() => useKeysRedirect(true));
    await hook.settle();
    expect(world.wordsResumed).toBeGreaterThan(0);
    expect(world.replace).toEqual(["/pair"]);
  });

  it("new words noted here, no answer yet: settled at the next sync; nothing is asked without them", async () => {
    const hook = renderHook(() => useKeysRedirect(true));
    await hook.settle();
    const before = world.wordsResumed;
    world.synced = "2026-12-25T10:00:00.000Z";
    hook.rerender();
    await hook.settle();
    expect(world.wordsResumed).toBe(before);
    world.notedWait = "unsure";
    world.synced = "2026-12-25T10:01:00.000Z";
    hook.rerender();
    await hook.settle();
    expect(world.wordsResumed).toBe(before + 1);
    hook.unmount();
  });

  it("the app coming back checks the kept words again (changed on another device, Y5); not while key work runs", async () => {
    const hook = renderHook(() => useKeysRedirect(true));
    await hook.settle();
    const before = world.wordsResumed;
    for (const l of appState.listeners) l("active");
    await hook.settle();
    expect(world.wordsResumed).toBe(before + 1);
    for (const l of appState.listeners) l("background");
    expect(world.wordsResumed).toBe(before + 1);

    let finish = () => {};
    const run = keyWork.run(() => new Promise<void>((r) => (finish = r)));
    await hook.settle();
    for (const l of appState.listeners) l("active");
    expect(world.wordsResumed).toBe(before + 1);
    finish();
    await run;
    await hook.settle();
    hook.unmount();
    expect(appState.listeners.size).toBe(0);
  });

  describe("left open, nothing to send", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());
    const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
    const MINUTE = 60_000;
    const app = (state: string) => {
      for (const listener of appState.listeners) listener(state);
    };

    it("another device's change of key is seen within five minutes, and leads to pairing once", async () => {
      const hook = renderHook(() => useKeysRedirect(true));
      await wait();
      const { checks } = world;
      await wait(4 * MINUTE);
      expect(world.asked).toBe(0);
      await wait(MINUTE);
      expect(world.asked).toBe(1);
      expect(world.replace).toEqual([]);
      // A screen opened meanwhile doesn't start the wait again.
      await wait(3 * MINUTE);
      world.pathname = "/plan";
      hook.rerender();
      world.passed = true;
      await wait(2 * MINUTE);
      expect(world.asked).toBe(2);
      expect(world.replace).toEqual(["/pair"]);
      await wait(60 * MINUTE);
      expect(world.asked).toBe(2);
      expect(world.checks).toBe(checks);
    });

    it("the app coming back asks at once, then five minutes later; away, nothing is asked", async () => {
      renderHook(() => useKeysRedirect(true));
      await wait();
      app("background");
      await wait(60 * MINUTE);
      expect(world.asked).toBe(0);
      app("active");
      await wait();
      expect(world.asked).toBe(1);
      await wait(5 * MINUTE - 1);
      expect(world.asked).toBe(1);
      await wait(1);
      expect(world.asked).toBe(2);
    });

    it("an hour of a server that doesn't answer: a question every five minutes", async () => {
      world.askFails = true;
      renderHook(() => useKeysRedirect(true));
      await wait(60 * MINUTE);
      expect(world.asked).toBe(12);
    });

    it.each([
      ["signed out", {}, false],
      ["offline", { online: false }, true],
      ["with no store open", { phase: "opening" }, true],
    ])("%s: nothing is asked", async (_what, at, signedIn) => {
      Object.assign(world, at);
      renderHook(() => useKeysRedirect(signedIn));
      await wait(30 * MINUTE);
      app("active");
      await wait(30 * MINUTE);
      expect(world.asked).toBe(0);
    });
  });

  describe("a rotation saved here", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());
    const settle = () => vi.advanceTimersByTimeAsync(0);

    it("that can't be checked offline holds nothing up, and is looked at again later", async () => {
      world.offline = true;
      world.saved = { step: "upload" };
      world.stale = true;
      const hook = renderHook(() => useKeysRedirect(true));
      await settle();
      // Offline, the launch goes on as if there were none.
      expect(world.resumed).toEqual([]);
      expect(world.replace).toEqual(["/pair"]);
      const asked = world.settled;
      world.offline = false;
      await vi.advanceTimersByTimeAsync(30_000);
      expect(world.settled).toBeGreaterThan(asked);
      expect(world.resumed).toHaveLength(1);
      hook.unmount();
    });

    it("that fails waits before it is tried again", async () => {
      world.saved = { step: "upload" };
      world.ends = new Error("offline");
      const hook = renderHook(() => useKeysRedirect(true));
      await settle();
      hook.rerender();
      await settle();
      expect(world.resumed).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(29_000);
      expect(world.resumed).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(world.resumed).toHaveLength(2);
      hook.unmount();
    });

    it.each(["the connection back", "a sync that went through"])(
      "that failed is tried again at once with %s",
      async (what) => {
        world.saved = { step: "commit" };
        world.ends = new Error("offline");
        world.online = what !== "the connection back";
        const hook = renderHook(() => useKeysRedirect(true));
        await settle();
        expect(world.resumed).toHaveLength(1);
        if (world.online) world.synced = "2026-12-25T10:00:00.000Z";
        else world.online = true;
        hook.rerender();
        await settle();
        expect(world.resumed).toHaveLength(2);
        // Once: the next try waits its turn.
        hook.rerender();
        await settle();
        expect(world.resumed).toHaveLength(2);
        hook.unmount();
      },
    );

    it("that keeps failing while syncs go through: once more at the first sync, then its waits grow; the connection back tries at once", async () => {
      world.saved = { step: "commit" };
      world.ends = new Error("a 503");
      const hook = renderHook(() => useKeysRedirect(true));
      await settle();
      expect(world.resumed).toHaveLength(1);
      const minute = async (minutes: number) => {
        // A sync every 15 s.
        for (let i = 0; i < minutes * 4; i++) {
          await vi.advanceTimersByTimeAsync(15_000);
          world.synced = new Date(Date.now()).toISOString();
          hook.rerender();
          await settle();
        }
      };
      await minute(1);
      expect(world.resumed).toHaveLength(2);
      await minute(2);
      expect(world.resumed).toHaveLength(3);
      await minute(7);
      expect(world.resumed).toHaveLength(3);
      world.online = false;
      hook.rerender();
      await settle();
      world.online = true;
      hook.rerender();
      await settle();
      expect(world.resumed).toHaveLength(4);
      hook.unmount();
    });

    it("past its commit, with the store gone, no other key is asked while it waits", async () => {
      world.phase = "noKey";
      world.pathname = "/";
      world.saved = { step: "switch" };
      world.ends = new Error("offline");
      const hook = renderHook(() => useKeysRedirect(true));
      await settle();
      expect(world.resumed).toHaveLength(1);
      expect(world.replace).toEqual([]);
      hook.unmount();
    });

    it("waits, unasked, while its new words aren't noted, and goes on once they are", async () => {
      world.saved = { step: "begin" };
      world.wordsWait = true;
      const hook = renderHook(() => useKeysRedirect(true));
      await settle();
      expect(world.resumed).toEqual([]);
      expect(world.replace).toEqual([]);
      // Noted on their page: back on Home, it goes on.
      world.wordsWait = false;
      world.pathname = "/";
      hook.rerender();
      await settle();
      expect(world.resumed).toHaveLength(1);
      hook.unmount();
    });

    it("whose words turn out to be noted first isn't tried in a loop", async () => {
      world.saved = { step: "upload" };
      world.ends = new WordsToNoteError();
      const hook = renderHook(() => useKeysRedirect(true));
      await settle();
      hook.rerender();
      await settle();
      expect(world.resumed).toHaveLength(1);
      expect(world.replace).toEqual([]);
      hook.unmount();
    });

    it("that another key passed leads to pairing", async () => {
      world.saved = { step: "upload" };
      world.ends = new RotationRefusedError();
      const hook = renderHook(() => useKeysRedirect(true));
      await settle();
      expect(world.replace).toEqual(["/pair"]);
      hook.unmount();
    });
  });
});
