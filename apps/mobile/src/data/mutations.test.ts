import { describe, expect, it, vi } from "vitest";
import { createMemoryStorage } from "./storage";
import { createDataStore } from "./store";
import { bootstrapFixture, tid, upsertBody } from "./test-fixtures";

// The device wiring loads native modules; screens' functions go through this
// stand-in store instead (offline, so nothing is sent).
const storage = createMemoryStorage();
const store = createDataStore({
  storage,
  api: {
    sync: vi.fn(async () => ({ results: [] })),
    bootstrap: vi.fn(async () => bootstrapFixture()),
  },
  engine: {
    accountBalance: (a) => a.startingBalance,
    potBalance: (p) => ({ balance: p.startingBalance, owedBack: 0 }),
    loanRemaining: (a) => a.startingBalance,
  },
});
store.setOnline(false);
vi.mock("./device", () => ({ dataStore: () => store }));

const mutations = await import("./mutations");

describe("mutations", () => {
  it("save, delete and undo reach the queue the screens read", async () => {
    await storage.saveCache(bootstrapFixture());
    const id = tid(1);
    expect(await mutations.saveTransaction(id, upsertBody())).toEqual({
      queuedOffline: true,
    });
    const shown = () =>
      store.getLocal().data?.transactions.find((t) => t.id === id);
    expect(shown()?.amount).toBe(1290);
    expect(store.getLocal().data?.delivery[id]).toBe("queued");

    await mutations.deleteTransaction(id);
    expect(shown()?.deletedAt).not.toBeNull();
    await mutations.undoDelete(id);
    expect(shown()?.deletedAt).toBeNull();
    expect((await storage.loadQueue()).pending).toHaveLength(1);

    await mutations.retryFailed(id);
    await mutations.discardFailed(id);
    await mutations.retryStorage();
    expect((await storage.loadQueue()).pending).toHaveLength(1);
  });
});
