import { describe, expect, it, vi } from "vitest";
import { createMemoryStorage } from "./storage";
import { createDataStore } from "./store";
import {
  bootstrapFixture,
  date,
  ids,
  month,
  tid,
  upsertBody,
} from "./test-fixtures";
import { deviceToday } from "./today";

// The device wiring loads native modules; screens' functions go through this
// stand-in store instead (offline, so nothing is sent).
const storage = createMemoryStorage();
const store = createDataStore({
  storage,
  api: {
    sync: vi.fn(async () => ({ results: [] })),
    bootstrap: vi.fn(async () => bootstrapFixture()),
    planMove: vi.fn(),
    lineOverridesPut: vi.fn(),
    lineOverridesDelete: vi.fn(),
    monthSummary: vi.fn(),
    transfersUpdate: vi.fn(),
    transfersDelete: vi.fn(),
    transfersRestore: vi.fn(),
    accountsCorrect: vi.fn(),
    closeMonth: vi.fn(),
    reopenMonth: vi.fn(),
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
const sync = await import("./sync");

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

describe("due mutations", () => {
  const body = {
    lineId: ids.lines.electricite,
    month: month("2026-12"),
    amount: 7120,
    accountId: ids.accounts.compteCourant,
  };

  it("validateDue queues the create; undoValidate deletes it (unsent: gone from the queue)", async () => {
    await storage.saveCache(bootstrapFixture());
    await storage.saveQueue({ pending: [], sent: [], parked: null });
    const { transactionId, queuedOffline } = await mutations.validateDue({
      ...body,
      date: date("2026-12-10"),
    });
    expect(queuedOffline).toBe(true);
    const shown = store
      .getLocal()
      .data?.transactions.find((t) => t.id === transactionId);
    expect(shown).toMatchObject({ source: "due", amount: 7120 });
    await mutations.undoValidate(transactionId);
    expect(
      (await storage.loadQueue()).pending.some(
        (o) => o.op.kind === "due.validate",
      ),
    ).toBe(false);
  });

  it("validating early dates the transaction today, never in the future", async () => {
    const { transactionId } = await mutations.validateDue({
      ...body,
      date: date("2099-01-28"),
    });
    const shown = store
      .getLocal()
      .data?.transactions.find((t) => t.id === transactionId);
    expect(shown?.date).toBe(deviceToday());
  });

  it("skipDue and undoSkip of an unsent skip leave nothing queued", async () => {
    const skip = { lineId: ids.lines.telephone, month: month("2026-12") };
    const { previous } = await mutations.skipDue(skip);
    expect(previous).toBeNull();
    await mutations.undoSkip(skip, previous);
    expect(
      (await storage.loadQueue()).pending.some((o) => o.op.kind === "due.skip"),
    ).toBe(false);
  });

  it("moveMoneyOnline and undoMove throw offline", async () => {
    await expect(
      mutations.moveMoneyOnline({
        month: month("2026-12"),
        fromLineId: ids.lines.coiffeur,
        toLineId: ids.lines.sorties,
        amount: 2000,
      }),
    ).rejects.toMatchObject({ code: "network" });
    await expect(mutations.undoMove([])).rejects.toMatchObject({
      code: "network",
    });
  });
});

describe("pot mutations", () => {
  const PENDING = ids.pendingTransfers.voyageBilletsDeTrain;

  it("markTransferDone queues the transfer (never in the future); undoTransferDone takes it back", async () => {
    const dones = async () =>
      (await storage.loadQueue()).pending
        .map((o) => o.op)
        .filter((op) => op.kind === "transfer.done");
    const { transactionId, queuedOffline } = await mutations.markTransferDone(
      PENDING,
      date("2099-01-28"),
    );
    expect(queuedOffline).toBe(true);
    expect(await dones()).toMatchObject([
      { id: PENDING, body: { date: deviceToday(), transactionId } },
    ]);
    await mutations.undoTransferDone(transactionId);
    expect(await dones()).toEqual([]);
  });

  it("the online-only pending writes throw offline", async () => {
    for (const call of [
      () => mutations.updatePendingOnline(PENDING, 15000),
      () => mutations.deletePendingOnline(PENDING),
      () => mutations.restorePendingOnline(PENDING),
    ])
      await expect(call()).rejects.toMatchObject({ code: "network" });
  });

  it("correctBalance offline queues an adjustment (of a pot too)", async () => {
    const livret = ids.accounts.livretA;
    const { queuedOffline } = await mutations.correctBalance(livret, 621000);
    expect(queuedOffline).toBe(true);
    await mutations.correctBalance(livret, 1, ids.pots.voyage);
    const ops = (await storage.loadQueue()).pending
      .map((o) => o.op)
      .filter((op) => op.kind === "tx.upsert" && op.body.type === "adjustment");
    expect(ops).toMatchObject([
      { kind: "tx.upsert", body: { type: "adjustment", potId: null } },
      { kind: "tx.upsert", body: { potId: ids.pots.voyage } },
    ]);
  });
});

describe("month close (online only)", () => {
  it("closeMonth and reopenMonth reject offline with the network marker and send nothing", async () => {
    await expect(
      mutations.closeMonth(month("2026-11"), { kind: "carry" }),
    ).rejects.toMatchObject({ code: "network" });
    await expect(mutations.reopenMonth(month("2026-11"))).rejects.toMatchObject(
      { code: "network" },
    );
  });
});

describe("sync", () => {
  it("retrySync (the sheet's Réessayer) sends the failed ops on no transaction again first", async () => {
    const retry = vi.spyOn(store, "retryUnattached");
    await sync.retrySync();
    expect(retry).toHaveBeenCalledOnce();
    retry.mockRestore();
  });

  it("syncNow sends the queue without retrying failed ops (they wait for Réessayer)", async () => {
    const retry = vi.spyOn(store, "retryUnattached");
    const send = vi.spyOn(store, "syncNow");
    await sync.syncNow();
    expect(send).toHaveBeenCalledOnce();
    expect(retry).not.toHaveBeenCalled();
    retry.mockRestore();
    send.mockRestore();
  });
});
