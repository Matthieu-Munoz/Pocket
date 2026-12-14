// The reminders read the local store (local-first, Task RMT1): the
// scheduler's data and a tap's link context come from the store's state,
// and a save or a pull reschedules, a sync status change doesn't.
import type { IsoDate } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { afterAll, describe, expect, it, vi } from "vitest";
import { upsertBody } from "@/data/test-fixtures";
import { type WorldStore, worldStore } from "@/ui/home/test-store";

const world = vi.hoisted(() => ({ current: null as WorldStore | null }));
vi.mock("@/data/local-store/device", () => ({
  localController: () => world.current?.controller,
}));
vi.mock("@/data/today", () => ({
  deviceToday: () => "2026-12-10" as IsoDate,
}));

world.current = await worldStore(W.today as IsoDate);
const { onDataChange, phoneData } = await import("./phone-data");

afterAll(() => world.current?.controller.sync()?.stop());

describe("the reminders' phone data", () => {
  it("is the local store's: setup done, novembre closed, today's rows", async () => {
    const data = await phoneData();
    expect(data?.settings.setupDoneAt).not.toBeNull();
    expect(data?.closes.some((c) => c.month === "2026-11")).toBe(true);
    expect(data?.today).toBe("2026-12-10");
  });

  it("tells of a save, not of a sync status change", async () => {
    const c = world.current?.controller;
    if (!c) throw new Error("no store");
    await c.sync()?.settled();
    const told = vi.fn();
    const stop = onDataChange(told);
    c.setOnline(false);
    c.setOnline(true);
    await c.sync()?.settled();
    expect(told).not.toHaveBeenCalled();

    await world.current?.store.run({
      type: "transaction.upsert",
      id: "01939a00-0000-7000-8000-0000000d0001" as never,
      body: upsertBody({ date: "2026-12-10" as IsoDate }),
    });
    expect(told).toHaveBeenCalled();
    stop();
  });

  it("leaves a store that can't open alone: no reopen, no loop through the reschedule", async () => {
    const saved = world.current;
    for (const phase of ["keyMissing", "noKey", "failed"] as const) {
      const open = vi.fn(async () => ({ phase }));
      world.current = {
        controller: { getPhase: () => ({ phase }), open },
      } as unknown as WorldStore;
      expect(await phoneData()).toBeNull();
      expect(open).not.toHaveBeenCalled();
    }
    world.current = saved;
  });
});
