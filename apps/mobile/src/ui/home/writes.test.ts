// The phone's automatic entries while setup runs: `startAutomatic` on a real
// local store, after each complete pull and once setup ends.
import type { Id, IsoDate } from "@pocket/shared";
import { afterEach, expect, it, vi } from "vitest";
import { type FirstMonthStore, firstMonthStore } from "./first-month-store";

const TODAY = "2026-12-20" as IsoDate;

const phone = vi.hoisted(() => ({
  world: null as unknown,
  syncedAt: null as string | null,
  listeners: new Set<() => void>(),
}));
const world = () => phone.world as FirstMonthStore;

vi.mock("@/data/local-store", () => ({ refreshLocal: vi.fn() }));
vi.mock("@/data/today", async (original) => ({
  ...(await original<typeof import("@/data/today")>()),
  deviceToday: () => TODAY,
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => ({
    getPhase: () => ({ phase: "ready", store: world().store }),
    getSyncStatus: () => ({ state: "idle", lastSyncedAt: phone.syncedAt }),
    subscribe: (listener: () => void) => {
      phone.listeners.add(listener);
      const stop = world().store.subscribe(listener);
      return () => {
        phone.listeners.delete(listener);
        stop();
      };
    },
  }),
}));

afterEach(() => {
  phone.syncedAt = null;
  phone.listeners.clear();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
/** A complete pull ends. */
const pulled = async (at: string) => {
  phone.syncedAt = at;
  for (const listener of phone.listeners) listener();
  await settle();
};

it("an automatic line due today, added during setup, waits for its end: a pull doesn't log it, the last step does, offline too", async () => {
  const s = await firstMonthStore(TODAY);
  phone.world = s;
  const { startAutomatic } = await import("./writes");
  startAutomatic();
  await settle();

  const logged = () => s.store.state.all("transaction").map((t) => t.lineId);
  const telephone = s.ids.telephone as Id;
  await s.api.linesPatch({
    params: { id: telephone },
    body: { automatic: true },
  } as never);
  await pulled("2026-12-20T10:01:00.000Z");
  expect(logged()).toEqual([]);

  const body = s.untouched(TODAY);
  expect(body.kept).not.toContain(telephone);
  const out = await s.store.run({
    type: "month.begin",
    body: { ...body, kept: [...body.kept, telephone] },
  });
  expect(out).not.toHaveProperty("error");
  // No pull since: the end of setup alone.
  await settle();
  expect(logged()).toEqual([telephone]);
});
