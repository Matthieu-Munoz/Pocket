// The port the sign-out reads (data-port.ts) with the old cache bound
// (local-first, Task RMT1: the controller's wipe leaves `pocket.db`).
import { describe, expect, it, vi } from "vitest";
import {
  HOME_LABEL_PREF,
  type LocalController,
  SYNC_STOPPED_PREF,
} from "./controller";
import { localDataPortOf } from "./data-port";

function fakeController(
  unsent: number,
  mode: "cloud" | "local" = "cloud",
  prefs: Record<string, string> = {},
) {
  return {
    unsentCount: vi.fn(async () => unsent),
    wipe: vi.fn(async () => {}),
    sync: () => null,
    syncMode: async () => mode,
    pocketPref: async (name: string) => prefs[name] ?? null,
    lockedMode: async () => null,
    closeKeys: vi.fn(() => () => {}),
  } as unknown as LocalController & {
    wipe: ReturnType<typeof vi.fn>;
  };
}

describe("the local data port's mode", () => {
  it("`local` kept: the data home", async () => {
    const port = localDataPortOf(() => fakeController(0, "local"));
    expect(await port.mode()).toEqual({ syncMode: "local", dataHome: true });
  });

  it("a stopped phone keeps `local` to leave the relay alone, but isn't the data home", async () => {
    const port = localDataPortOf(() =>
      fakeController(0, "local", { [SYNC_STOPPED_PREF]: "1" }),
    );
    expect(await port.mode()).toEqual({ syncMode: "local", dataHome: false });
  });

  it("a stopped phone names the phone that keeps the budget (the sign-out says so)", async () => {
    const port = localDataPortOf(() =>
      fakeController(0, "local", {
        [SYNC_STOPPED_PREF]: "1",
        [HOME_LABEL_PREF]: "Pixel 8",
      }),
    );
    expect(await port.mode()).toEqual({
      syncMode: "local",
      dataHome: false,
      keptOn: "Pixel 8",
    });
  });
});

describe("the local data port without its key", () => {
  it("reads the mode of the copy moved aside, which no file can be made from", async () => {
    const c = Object.assign(fakeController(0), {
      lockedMode: async () => ({ syncMode: "local", dataHome: true }),
    });
    const port = localDataPortOf(() => c as unknown as LocalController);
    expect(await port.mode()).toEqual({
      syncMode: "local",
      dataHome: true,
      locked: true,
    });
  });
});

describe("the local data port with the old cache", () => {
  it("counts the old queue's unsent operations with the store's", async () => {
    const c = fakeController(2);
    const port = localDataPortOf(() => c, {
      unsent: async () => 3,
      clear: async () => {},
    });
    expect(await port.unsent()).toBe(5);
  });

  it("the wipe removes the store, then empties the old cache", async () => {
    const c = fakeController(0);
    const order: string[] = [];
    c.wipe.mockImplementation(async () => {
      order.push("store");
    });
    const port = localDataPortOf(() => c, {
      unsent: async () => 0,
      clear: async () => {
        order.push("old cache");
      },
    });
    await port.wipe();
    expect(order).toEqual(["store", "old cache"]);
  });

  it("a store that fails to go keeps the old cache too", async () => {
    const c = fakeController(0);
    c.wipe.mockRejectedValue(new Error("disk"));
    const clear = vi.fn(async () => {});
    const port = localDataPortOf(() => c, { unsent: async () => 0, clear });
    await expect(port.wipe()).rejects.toThrow("disk");
    expect(clear).not.toHaveBeenCalled();
  });

  it("the wipe forgets the words kept here once the budget is gone, never before", async () => {
    const c = fakeController(0);
    const order: string[] = [];
    c.wipe.mockImplementation(async () => {
      order.push("store");
    });
    const words = {
      prepare: async () => {
        order.push("prepare");
        return async () => void order.push("settle");
      },
      forget: vi.fn(async () => {
        order.push("words");
      }),
    };
    const port = localDataPortOf(() => c, undefined, {}, words);
    await port.wipe();
    // Read with the key still here, applied once the budget has gone.
    expect(order).toEqual(["prepare", "store", "settle", "words"]);

    c.wipe.mockRejectedValue(new Error("disk"));
    words.forget.mockClear();
    await expect(port.wipe()).rejects.toThrow("disk");
    expect(words.forget).not.toHaveBeenCalled();
  });

  it("an old cache that can't be read counts as one unsent change: SUPPRIMER is asked", async () => {
    const c = fakeController(0);
    const port = localDataPortOf(() => c, {
      unsent: () => Promise.reject(new Error("locked")),
      clear: async () => {},
    });
    expect(await port.unsent()).toBe(1);
  });
});

describe("the data home and the plain export (local-only, LO1–LO2)", () => {
  it("the phone that keeps `local` for its Pocket is its data home", async () => {
    const c = {
      ...fakeController(0),
      syncMode: async () => "local" as const,
    } as unknown as LocalController;
    expect(await localDataPortOf(() => c).mode()).toEqual({
      syncMode: "local",
      dataHome: true,
    });
    expect(await localDataPortOf(() => fakeController(0)).mode()).toEqual({
      syncMode: "cloud",
      dataHome: false,
    });
  });

  it("passes the plain export through for the sign-out dialog", async () => {
    const exportPlain = vi.fn(async () => true);
    const port = localDataPortOf(() => fakeController(1), undefined, {
      exportPlain,
    });
    expect(await port.exportPlain?.()).toBe(true);
    expect(localDataPortOf(() => fakeController(1)).exportPlain).toBe(
      undefined,
    );
  });
});

it("forgets the phrase even when opening the old cache fails", async () => {
  const forget = vi.fn(async () => {});
  const port = localDataPortOf(
    () => fakeController(0),
    {
      unsent: async () => 0,
      clear: async () => {
        throw new Error("cache");
      },
    },
    {},
    { prepare: async () => async () => {}, forget },
  );
  await expect(port.wipe()).rejects.toThrow("cache");
  expect(forget).toHaveBeenCalledOnce();
});
