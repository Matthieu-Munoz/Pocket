// The app lock (app-lock.md, design §8.6): off by default; on, Pocket is
// locked at launch (the quick-add shortcut's cold start too) and after 5
// minutes in the background; the fingerprint or the phone's screen lock
// opens it; FLAG_SECURE while locked. It gates the screens, never the key:
// a phone whose screen lock went away is let in.
import { describe, expect, it, vi } from "vitest";
import {
  type AppLockDeps,
  createAppLock,
  LOCK_AFTER_MS,
  lockOnAppState,
  PROMPT_AWAY_MS,
} from "./lock-model";

function setup(over: Partial<AppLockDeps> & { on?: boolean } = {}) {
  let now = 1_000_000;
  let enabled = over.on ?? true;
  const secure: boolean[] = [];
  const asked: number[] = [];
  const titles: string[] = [];
  let answer: "success" | "cancel" | "unavailable" = "success";
  const lock = createAppLock({
    enabled: () => enabled,
    saveEnabled: async (on) => {
      enabled = on;
    },
    now: () => now,
    authenticate: async (title) => {
      asked.push(now);
      titles.push(title);
      return answer;
    },
    setSecure: (on) => {
      secure.push(on);
    },
    ...over,
  });
  return {
    lock,
    secure,
    asked,
    titles,
    stored: () => enabled,
    later: (ms: number) => {
      now += ms;
    },
    answer: (a: typeof answer) => {
      answer = a;
    },
  };
}

describe("a lock whose setting can't be read", () => {
  it("counts as on; the prompt opens it, and it is read again then", async () => {
    let setting: boolean | "unread" = "unread";
    const t = setup({ enabled: () => setting });
    expect(t.lock.getState()).toBe("locked");
    expect(t.lock.unread()).toBe(true);
    expect(t.lock.enabled()).toBe(true);
    expect(t.secure).toEqual([true]);
    await t.lock.unlock();
    expect(t.lock.getState()).toBe("open");
    // Still unread: 5 minutes away locks again.
    expect(t.lock.unread()).toBe(true);
    t.lock.background();
    t.later(LOCK_AFTER_MS);
    t.lock.foreground();
    expect(t.lock.getState()).toBe("locked");
    setting = false;
    await t.lock.unlock();
    expect(t.lock.unread()).toBe(false);
    expect(t.lock.enabled()).toBe(false);
  });

  it("a phone that says it has no screen lock is let in; a cancel isn't", async () => {
    const t = setup({ enabled: () => "unread" });
    t.answer("cancel");
    await t.lock.unlock();
    expect(t.lock.getState()).toBe("locked");
    t.answer("unavailable");
    await t.lock.unlock();
    expect(t.lock.getState()).toBe("open");
  });

  it("signed out from it: open, the setting gone, even if that can't be saved", async () => {
    const saved: boolean[] = [];
    const t = setup({
      enabled: () => "unread",
      saveEnabled: async (on) => {
        saved.push(on);
        throw new Error("keystore");
      },
    });
    await t.lock.signedOut();
    expect(saved).toEqual([false]);
    expect(t.lock.getState()).toBe("open");
    expect(t.lock.enabled()).toBe(false);
    expect(t.secure.at(-1)).toBe(false);
  });

  it("the phone's own: a keystore that throws reads as locked", async () => {
    vi.resetModules();
    vi.doMock("expo", () => ({ requireOptionalNativeModule: () => null }));
    vi.doMock("expo-intent-launcher", () => ({}));
    vi.doMock("expo-local-authentication", () => ({}));
    vi.doMock("expo-secure-store", () => ({
      getItem: () => {
        throw new Error("keystore");
      },
    }));
    try {
      const { appLock } = await import("./lock-device");
      expect(appLock.getState()).toBe("locked");
      expect(appLock.unread()).toBe(true);
    } finally {
      vi.doUnmock("expo");
    }
  });
});

describe("the app lock", () => {
  it("off (the default): never locked, nothing asked, the window not secured", async () => {
    const t = setup({ on: false });
    expect(t.lock.getState()).toBe("open");
    t.lock.background();
    t.later(LOCK_AFTER_MS * 10);
    t.lock.foreground();
    expect(t.lock.getState()).toBe("open");
    await t.lock.unlock();
    expect(t.asked).toEqual([]);
    expect(t.secure).toEqual([]);
  });

  it("on: locked from launch (the quick-add shortcut's too), the window secured", () => {
    const t = setup();
    expect(t.lock.getState()).toBe("locked");
    expect(t.secure).toEqual([true]);
  });

  it("the fingerprint or the code opens it; the window no longer secured", async () => {
    const t = setup();
    await t.lock.unlock();
    expect(t.asked).toHaveLength(1);
    expect(t.lock.getState()).toBe("open");
    expect(t.secure.at(-1)).toBe(false);
  });

  it("cancelled: stays locked; _Déverrouiller_ asks again", async () => {
    const t = setup();
    t.answer("cancel");
    await t.lock.unlock();
    expect(t.lock.getState()).toBe("locked");
    t.answer("success");
    await t.lock.unlock();
    expect(t.asked).toHaveLength(2);
    expect(t.lock.getState()).toBe("open");
  });

  it("one prompt at a time", async () => {
    const t = setup();
    await Promise.all([t.lock.unlock(), t.lock.unlock()]);
    expect(t.asked).toHaveLength(1);
  });

  it("back within 5 minutes: still open; after 5 minutes away: locked again", async () => {
    const t = setup();
    await t.lock.unlock();
    t.lock.background();
    t.later(LOCK_AFTER_MS - 1);
    t.lock.foreground();
    expect(t.lock.getState()).toBe("open");
    t.lock.background();
    t.later(LOCK_AFTER_MS);
    t.lock.foreground();
    expect(t.lock.getState()).toBe("locked");
  });

  it("the phone's clock set back by the time away: still locked, the time is the since-boot clock's (R7)", async () => {
    vi.resetModules();
    const phone = { wall: Date.parse("2026-12-10T18:00:00Z"), elapsed: 9_000 };
    vi.useFakeTimers({ now: phone.wall, toFake: ["Date"] });
    vi.doMock("expo", () => ({
      requireOptionalNativeModule: (name: string) =>
        name === "PocketClock"
          ? { elapsedRealtime: () => phone.elapsed, bootCount: () => 7 }
          : null,
    }));
    vi.doMock("expo-intent-launcher", () => ({}));
    vi.doMock("expo-local-authentication", () => ({
      SecurityLevel: { NONE: 0 },
      getEnrolledLevelAsync: async () => 2,
      authenticateAsync: async () => ({ success: true }),
    }));
    vi.doMock("expo-secure-store", () => ({ getItem: () => "on" }));
    try {
      const { appLock } = await import("./lock-device");
      appLock.foreground();
      await appLock.unlock();
      expect(appLock.getState()).toBe("open");
      // Six minutes away, and the clock put back six minutes before the return.
      appLock.background();
      phone.elapsed += LOCK_AFTER_MS + 60_000;
      vi.setSystemTime(phone.wall);
      appLock.foreground();
      expect(appLock.getState()).toBe("locked");
      // A short trip with the clock set to 2030: no lock.
      await appLock.unlock();
      appLock.background();
      phone.elapsed += 10_000;
      vi.setSystemTime(Date.parse("2030-06-15T10:00:00Z"));
      appLock.foreground();
      expect(appLock.getState()).toBe("open");
    } finally {
      vi.useRealTimers();
      vi.doUnmock("expo");
    }
  });

  it("the switch's title is the system prompt's, and only its success is stored", async () => {
    vi.resetModules();
    const titles: string[] = [];
    const stored: string[] = [];
    let success = false;
    vi.doMock("expo", () => ({ requireOptionalNativeModule: () => null }));
    vi.doMock("expo-intent-launcher", () => ({}));
    vi.doMock("expo-local-authentication", () => ({
      SecurityLevel: { NONE: 0 },
      getEnrolledLevelAsync: async () => 2,
      authenticateAsync: async (o: { promptMessage: string }) => {
        titles.push(o.promptMessage);
        return success ? { success } : { success, error: "user_cancel" };
      },
    }));
    vi.doMock("expo-secure-store", () => ({
      getItem: () => null,
      setItemAsync: async (_: string, value: string) => {
        stored.push(value);
      },
      deleteItemAsync: async () => {
        stored.push("off");
      },
    }));
    try {
      const { appLock } = await import("./lock-device");
      expect(await appLock.setEnabled(true)).toBe(false);
      expect(stored).toEqual([]);
      success = true;
      expect(await appLock.setEnabled(true)).toBe(true);
      expect(await appLock.setEnabled(false)).toBe(true);
      expect(stored).toEqual(["on", "off"]);
      expect(titles).toEqual([
        "Verrouiller Pocket",
        "Verrouiller Pocket",
        "Ne plus verrouiller Pocket",
      ]);
    } finally {
      vi.doUnmock("expo");
    }
  });

  it("a clock set back while away counts as away long enough", async () => {
    const t = setup();
    await t.lock.unlock();
    t.lock.background();
    t.later(-60_000);
    t.lock.foreground();
    expect(t.lock.getState()).toBe("locked");
  });

  it("going to the background secures the window at once (the recents thumbnail), cleared back in time", async () => {
    const t = setup();
    await t.lock.unlock();
    t.lock.background();
    expect(t.secure.at(-1)).toBe(true);
    t.later(1_000);
    t.lock.foreground();
    expect(t.secure.at(-1)).toBe(false);
  });

  it("the prompt's own pauses (the phone's PIN screen) neither lock nor ask again", async () => {
    let t: ReturnType<typeof setup>;
    // The PIN screen sends Pocket to the background while the prompt runs.
    t = setup({
      authenticate: async () => {
        t.lock.background();
        t.later(LOCK_AFTER_MS * 2);
        t.lock.foreground();
        return "success";
      },
    });
    await t.lock.unlock();
    expect(t.lock.getState()).toBe("open");
  });

  it("opened while Pocket is away (the PIN screen answers first): back at once it is open, the window secured meanwhile", async () => {
    const t = setup();
    t.lock.foreground();
    const shown = t.lock.promptIfOwed();
    t.lock.background();
    await shown;
    expect(t.lock.getState()).toBe("open");
    expect(t.secure.at(-1)).toBe(true);
    t.later(500);
    t.lock.foreground();
    expect(t.lock.getState()).toBe("open");
    expect(t.secure.at(-1)).toBe(false);
  });

  it("opened while Pocket is away, and back after 5 minutes: locked again", async () => {
    const t = setup();
    t.lock.foreground();
    const shown = t.lock.promptIfOwed();
    t.lock.background();
    await shown;
    t.later(LOCK_AFTER_MS);
    t.lock.foreground();
    expect(t.lock.getState()).toBe("locked");
  });

  it("at launch the prompt opens by itself once Pocket is in front, even when it wasn't yet at first", async () => {
    const t = setup();
    // The first look: not in front yet (`AppState` not "active").
    await t.lock.promptIfOwed();
    expect(t.asked).toEqual([]);
    t.lock.foreground();
    await t.lock.promptIfOwed();
    expect(t.asked).toHaveLength(1);
    expect(t.lock.getState()).toBe("open");
  });

  it("cancelled in front (the person's _Annuler_): the lock screen stays, no prompt again by itself", async () => {
    const t = setup();
    t.answer("cancel");
    t.lock.foreground();
    await t.lock.promptIfOwed();
    t.lock.foreground();
    await t.lock.promptIfOwed();
    expect(t.asked).toHaveLength(1);
    expect(t.lock.getState()).toBe("locked");
  });

  it("left while the prompt shows (the system cancels it): back, it opens again by itself", async () => {
    const t = setup();
    t.answer("cancel");
    t.lock.foreground();
    const shown = t.lock.promptIfOwed();
    t.lock.background();
    await shown;
    expect(t.lock.getState()).toBe("locked");
    t.later(PROMPT_AWAY_MS);
    t.answer("success");
    t.lock.foreground();
    await t.lock.promptIfOwed();
    expect(t.asked).toHaveLength(2);
    expect(t.lock.getState()).toBe("open");
  });

  it("the phone's PIN screen cancelled (the prompt's own trip away): no prompt again by itself, whichever comes first", async () => {
    // The answer before Pocket is back in front.
    const t = setup();
    t.answer("cancel");
    t.lock.foreground();
    const shown = t.lock.promptIfOwed();
    t.lock.background();
    await shown;
    t.later(PROMPT_AWAY_MS - 1);
    t.lock.foreground();
    await t.lock.promptIfOwed();
    expect(t.asked).toHaveLength(1);

    // Back in front before the answer.
    let answer: (a: "cancel") => void = () => {};
    const u = setup({
      authenticate: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    u.lock.foreground();
    const asking = u.lock.promptIfOwed();
    u.lock.background();
    u.later(30_000);
    u.lock.foreground();
    answer("cancel");
    await asking;
    u.later(30_000);
    u.lock.foreground();
    await u.lock.promptIfOwed();
    expect(u.lock.getState()).toBe("locked");
    // Only `Déverrouiller` asks again.
    let asked = 0;
    const v = setup({
      authenticate: async () => {
        asked++;
        return "cancel";
      },
    });
    v.lock.foreground();
    await v.lock.promptIfOwed();
    await v.lock.promptIfOwed();
    expect(asked).toBe(1);
  });

  it("locked again after 5 minutes away: the prompt is owed once, in front", async () => {
    const t = setup();
    t.lock.foreground();
    await t.lock.promptIfOwed();
    t.lock.background();
    t.later(LOCK_AFTER_MS);
    t.lock.foreground();
    expect(t.lock.getState()).toBe("locked");
    await t.lock.promptIfOwed();
    expect(t.asked).toHaveLength(2);
    expect(t.lock.getState()).toBe("open");
  });

  it("the gate's AppState: a cold start not yet active at first gets its prompt on becoming active", async () => {
    const t = setup();
    lockOnAppState(t.lock, "unknown");
    expect(t.asked).toEqual([]);
    lockOnAppState(t.lock, "active");
    await Promise.resolve();
    expect(t.asked).toHaveLength(1);
  });

  it("the gate's AppState: back after the system cancelled the prompt, it opens again", async () => {
    const t = setup();
    t.answer("cancel");
    t.lock.foreground();
    const shown = t.lock.promptIfOwed();
    lockOnAppState(t.lock, "background");
    await shown;
    t.later(60_000);
    lockOnAppState(t.lock, "active");
    expect(t.asked).toHaveLength(2);
  });

  it("the gate's AppState: a lock coming on now leaves its prompt to the lock's window", async () => {
    const t = setup();
    t.lock.foreground();
    await t.lock.promptIfOwed();
    lockOnAppState(t.lock, "background");
    t.later(LOCK_AFTER_MS);
    lockOnAppState(t.lock, "active");
    expect(t.lock.getState()).toBe("locked");
    expect(t.asked).toHaveLength(1);
    await t.lock.promptIfOwed();
    expect(t.asked).toHaveLength(2);
  });

  it("off: nothing is owed", async () => {
    const t = setup({ on: false });
    t.lock.foreground();
    await t.lock.promptIfOwed();
    expect(t.asked).toEqual([]);
  });

  it("no screen lock on the phone any more: let in, never locked out", async () => {
    const t = setup();
    t.answer("unavailable");
    await t.lock.unlock();
    expect(t.lock.getState()).toBe("open");
  });

  it("turned on: nothing locks until the next launch or 5 minutes away; turned off: open at once", async () => {
    const t = setup({ on: false });
    await t.lock.setEnabled(true);
    expect(t.lock.getState()).toBe("open");
    expect(t.lock.enabled()).toBe(true);
    t.lock.background();
    t.later(LOCK_AFTER_MS);
    t.lock.foreground();
    expect(t.lock.getState()).toBe("locked");
    await t.lock.setEnabled(false);
    expect(t.lock.getState()).toBe("open");
    expect(t.secure.at(-1)).toBe(false);
  });

  it("tells who listens when it locks and opens", async () => {
    const t = setup();
    let told = 0;
    t.lock.subscribe(() => told++);
    await t.lock.unlock();
    expect(told).toBeGreaterThan(0);
  });
});

// Owner round 4, §4: the switch asks before it changes, both ways.
describe("the switch asks first", () => {
  type Answer = "success" | "cancel" | "unavailable";
  /** Open and in front, its next prompts answered by hand. */
  async function opened(on: boolean, over: Partial<AppLockDeps> = {}) {
    const answers: ((a: Answer) => void)[] = [];
    let byHand = false;
    const titles: string[] = [];
    const t = setup({
      on,
      authenticate: (title) => {
        titles.push(title);
        return byHand
          ? new Promise((resolve) => answers.push(resolve))
          : Promise.resolve("success");
      },
      ...over,
    });
    lockOnAppState(t.lock, "active");
    await t.lock.unlock();
    byHand = true;
    titles.length = 0;
    return { ...t, titles, answer: (a: Answer) => answers.shift()?.(a) };
  }

  it.each([
    [true, "Verrouiller Pocket"],
    [false, "Ne plus verrouiller Pocket"],
  ])(
    "to %s: one prompt, its own title, saved only on success",
    async (next, title) => {
      const t = await opened(!next);
      const change = t.lock.setEnabled(next);
      expect(t.titles).toEqual([title]);
      expect(t.lock.enabled()).toBe(!next);
      expect(t.stored()).toBe(!next);
      t.answer("success");
      expect(await change).toBe(true);
      expect(t.titles).toHaveLength(1);
      expect(t.lock.enabled()).toBe(next);
      expect(t.stored()).toBe(next);
      expect(t.lock.getState()).toBe("open");
    },
  );

  it("the lock screen's prompt keeps its title", async () => {
    const t = setup();
    await t.lock.unlock();
    expect(t.titles).toEqual(["Déverrouiller Pocket"]);
  });

  it.each([true, false])("to %s, cancelled: nothing changes", async (next) => {
    const t = await opened(!next);
    const change = t.lock.setEnabled(next);
    t.answer("cancel");
    expect(await change).toBe(false);
    expect(t.lock.enabled()).toBe(!next);
    expect(t.stored()).toBe(!next);
    expect(t.lock.getState()).toBe("open");
    // And the switch can be tapped again.
    const again = t.lock.setEnabled(next);
    t.answer("success");
    expect(await again).toBe(true);
  });

  it.each([true, false])(
    "to %s, the prompt or the save rejects: nothing changes, nothing thrown",
    async (next) => {
      let saves = 0;
      const prompt = setup({
        on: !next,
        authenticate: async () => {
          throw new Error("no prompt");
        },
        saveEnabled: async () => {
          saves++;
        },
      });
      expect(await prompt.lock.setEnabled(next)).toBe(false);
      expect(prompt.lock.enabled()).toBe(!next);
      expect(saves).toBe(0);

      const save = await opened(!next, {
        saveEnabled: async () => {
          throw new Error("no keystore");
        },
      });
      const change = save.lock.setEnabled(next);
      save.answer("success");
      expect(await change).toBe(false);
      expect(save.lock.enabled()).toBe(!next);
      expect(save.stored()).toBe(!next);
      expect(save.lock.getState()).toBe("open");
    },
  );

  it("no screen lock on the phone any more: off works, on doesn't", async () => {
    const off = await opened(true);
    const turnOff = off.lock.setEnabled(false);
    off.answer("unavailable");
    expect(await turnOff).toBe(true);
    expect(off.stored()).toBe(false);

    const on = await opened(false);
    const turnOn = on.lock.setEnabled(true);
    on.answer("unavailable");
    expect(await turnOn).toBe(false);
    expect(on.lock.enabled()).toBe(false);
    expect(on.stored()).toBe(false);
  });

  it("a second tap while the prompt is open does nothing; the value it has already asks nothing", async () => {
    const t = await opened(false);
    const change = t.lock.setEnabled(true);
    expect(await t.lock.setEnabled(true)).toBe(false);
    expect(await t.lock.setEnabled(false)).toBe(false);
    expect(t.titles).toHaveLength(1);
    t.answer("success");
    expect(await change).toBe(true);
    expect(await t.lock.setEnabled(true)).toBe(false);
    expect(t.titles).toHaveLength(1);
  });

  // Every switch, every answer, and the answer before or after the return.
  for (const next of [true, false])
    for (const answer of ["success", "cancel"] as const)
      for (const first of ["answer", "return"] as const)
        it(`to ${next}, ${answer}, the ${first} first: the prompt's own trip away locks nothing and owes nothing; the next 5 minutes away lock as usual`, async () => {
          const t = await opened(!next);
          const states: string[] = [];
          t.lock.subscribe(() => states.push(t.lock.getState()));
          const change = t.lock.setEnabled(next);
          lockOnAppState(t.lock, "background");
          t.later(20_000);
          if (first === "return") lockOnAppState(t.lock, "active");
          t.answer(answer);
          await change;
          t.later(PROMPT_AWAY_MS);
          if (first === "answer") lockOnAppState(t.lock, "active");
          await t.lock.promptIfOwed();
          expect(t.lock.getState()).toBe("open");
          expect(states).not.toContain("locked");
          expect(t.titles).toHaveLength(1);
          expect(t.secure.at(-1) ?? false).toBe(false);

          lockOnAppState(t.lock, "background");
          t.later(LOCK_AFTER_MS);
          lockOnAppState(t.lock, "active");
          expect(t.lock.getState()).toBe(t.stored() ? "locked" : "open");
        });

  it("a long trip ends with a success: never locked on the way", async () => {
    const t = await opened(true);
    const states: string[] = [];
    t.lock.subscribe(() => states.push(t.lock.getState()));
    const change = t.lock.setEnabled(false);
    lockOnAppState(t.lock, "background");
    t.later(LOCK_AFTER_MS);
    lockOnAppState(t.lock, "active");
    t.answer("success");
    await change;
    expect(states).not.toContain("locked");
    expect(t.secure.at(-1)).toBe(false);
  });

  it.each(["answer", "return"])(
    "left for 5 minutes with the prompt open, then cancelled (the %s first): locked, the window secured meanwhile",
    async (first) => {
      const t = await opened(true);
      const change = t.lock.setEnabled(false);
      lockOnAppState(t.lock, "background");
      expect(t.secure.at(-1)).toBe(true);
      if (first === "answer") {
        t.answer("cancel");
        await change;
      }
      t.later(LOCK_AFTER_MS);
      lockOnAppState(t.lock, "active");
      if (first === "return") {
        t.answer("cancel");
        await change;
      }
      expect(t.lock.getState()).toBe("locked");
      expect(t.lock.enabled()).toBe(true);
      expect(t.secure.at(-1)).toBe(true);
      void t.lock.promptIfOwed();
      expect(t.titles.at(-1)).toBe("Déverrouiller Pocket");
    },
  );

  it("cancelled after 5 minutes away: the lock screen's prompt opens at once, when the gate asks in the same turn", async () => {
    const t = await opened(true);
    // React runs the gate's effect in a microtask queued by the change.
    t.lock.subscribe(() => {
      if (t.lock.getState() === "locked") {
        queueMicrotask(() => void t.lock.promptIfOwed());
      }
    });
    const before = t.titles.length;
    const change = t.lock.setEnabled(false);
    lockOnAppState(t.lock, "background");
    t.later(LOCK_AFTER_MS);
    lockOnAppState(t.lock, "active");
    t.answer("cancel");
    expect(await change).toBe(false);
    await Promise.resolve();
    expect(t.titles.slice(before)).toEqual([
      "Ne plus verrouiller Pocket",
      "Déverrouiller Pocket",
    ]);
  });
});

// Phase 7, R2 (docs/design/states.md § The app lock): every sequence of
// up to six of the gate's moves, the clock jumping to 2030 and back among
// them. What must hold after each move, with the lock on:
// - locked, the window is secured;
// - in the background, the window is secured (the recents thumbnail);
// - back in front after 5 minutes or more away by the wall clock (or a
//   clock set back past the leaving), it is locked, whatever came before.
//   The wall clock is the only one read: a clock set back by about the time
//   away reads as a short absence (R7).
describe("the app lock, every sequence (exhaustive, length ≤ 6)", () => {
  type Move =
    | "away"
    | "front"
    | "wait1s"
    | "wait6min"
    | "to2030"
    | "back"
    | "success"
    | "cancel";
  const MOVES: Move[] = [
    "away",
    "front",
    "wait1s",
    "wait6min",
    "to2030",
    "back",
    "success",
    "cancel",
  ];
  const YEARS = 4 * 365 * 24 * 3600_000;

  /** Lets a prompt answered at once finish (its then and finally). */
  const settle = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };

  async function play(path: Move[]) {
    const t = setup();
    let inFront = false;
    let awayFor = 0;
    const secureNow = () => t.secure.at(-1) ?? false;
    lockOnAppState(t.lock, "active");
    inFront = true;
    await settle();
    for (const move of path) {
      switch (move) {
        case "away":
          if (!inFront) continue;
          lockOnAppState(t.lock, "background");
          inFront = false;
          awayFor = 0;
          break;
        case "front": {
          if (inFront) continue;
          const wasOpen = t.lock.getState() === "open";
          lockOnAppState(t.lock, "active");
          inFront = true;
          if (wasOpen && (awayFor >= LOCK_AFTER_MS || awayFor < 0))
            expect(t.lock.getState(), path.join(" ")).toBe("locked");
          break;
        }
        case "wait1s":
          t.later(1000);
          awayFor += 1000;
          break;
        case "wait6min":
          t.later(6 * 60_000);
          awayFor += 6 * 60_000;
          break;
        case "to2030":
          t.later(YEARS);
          awayFor += YEARS;
          break;
        case "back":
          t.later(-YEARS);
          awayFor -= YEARS;
          break;
        case "success":
        case "cancel":
          t.answer(move);
          if (inFront) await t.lock.unlock();
          break;
      }
      await settle();
      if (t.lock.getState() === "locked")
        expect(secureNow(), `${path.join(" ")}: locked, not secured`).toBe(
          true,
        );
      if (!inFront)
        expect(secureNow(), `${path.join(" ")}: away, not secured`).toBe(true);
    }
  }

  it("holds for all of them", async () => {
    let count = 0;
    const walk = async (path: Move[]) => {
      await play(path);
      count++;
      if (path.length === 6) return;
      for (const m of MOVES) await walk([...path, m]);
    };
    await walk([]);
    expect(count).toBe(
      [0, 1, 2, 3, 4, 5, 6].reduce((s, n) => s + MOVES.length ** n, 0),
    );
  }, 60_000);
});
