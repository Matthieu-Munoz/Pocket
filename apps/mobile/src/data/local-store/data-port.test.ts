// The port the sign-out reads (data-port.ts) with the old cache bound
// (local-first, Task RMT1: the controller's wipe leaves `pocket.db`).
import { describe, expect, it, vi } from "vitest";
import type { LocalController } from "./controller";
import { localDataPortOf } from "./data-port";

function fakeController(unsent: number) {
  return {
    unsentCount: vi.fn(async () => unsent),
    wipe: vi.fn(async () => {}),
    sync: () => null,
    syncMode: async () => "cloud" as const,
  } as unknown as LocalController & {
    wipe: ReturnType<typeof vi.fn>;
  };
}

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
