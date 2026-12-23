import { DatabaseSync } from "node:sqlite";
import {
  ApiError,
  CAUGHT_UP_MS,
  exportDataFrom,
  type Id,
  type IsoDate,
  type LocalStore,
  type MonthKey,
  monthSummaryOf,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RelaySyncStatus } from "@/data/local-store";
import { createLocalController } from "@/data/local-store/controller";
import { createKeyStore } from "@/data/local-store/key-store";
import { createSqliteAdapter } from "@/data/local-store/sqlite-adapter";
import {
  FakeRelay,
  provider,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
} from "@/data/local-store/test-support";
import { upsertBody } from "@/data/test-fixtures";
import { type HeroState, heroChange } from "../objects/roll";
import { ownChangeNow } from "../own-change";
import { CAUGHT_UP_WAIT_MS, createWrites, type Writes } from "./store-writes";

vi.mock("@/data/local-store", () => ({}));

const today = W.today as IsoDate;
const DEC = "2026-12" as MonthKey;
const NOW = Date.parse("2026-12-10T10:00:00.000Z");

let store: LocalStore;
let status: RelaySyncStatus;
let refresh: () => Promise<void>;
let syncFixture: () => Promise<void>;
let writes: Writes;
const stops: (() => void)[] = [];

beforeEach(async () => {
  let n = 0;
  const items = new Map<string, string>();
  const relay = new FakeRelay();
  const c = createLocalController({
    adapter: async () =>
      createSqliteAdapter(testDb(new DatabaseSync(":memory:"))),
    keys: createKeyStore({
      getItemAsync: async (k) => items.get(k) ?? null,
      setItemAsync: async (k, v) => {
        items.set(k, v);
      },
      deleteItemAsync: async (k) => {
        items.delete(k);
      },
    }),
    provider,
    relay: {
      pull: async (after) => relay.pull(after),
      push: async (rows) => relay.push(rows),
    },
    wallMs: () => NOW + n,
    today: () => today,
    newId: () =>
      `01939a00-0000-7000-8000-${(++n).toString(16).padStart(12, "0")}` as Id,
  });
  stops.push(() => c.sync()?.stop());
  store = await c.startWithKey({
    pocketId: TEST_POCKET_ID,
    deviceId: TEST_DEVICE_ID,
    epoch: 1,
    dataKey: TEST_DATA_KEY,
  });
  await store.run({
    type: "legacy.import",
    body: exportDataFrom(stateFromWorld(W)),
  });
  status = {
    state: "idle",
    outbox: 0,
    quarantine: 0,
    lastSyncedAt: null,
    error: null,
  };
  refresh = async () => {};
  syncFixture = async () => {
    await c.sync()?.refresh();
    expect(store.outboxCount).toBe(0);
    status = { ...status, lastSyncedAt: new Date(NOW).toISOString() };
  };
  writes = createWrites({
    store: () => store,
    status: () => status,
    refresh: () => refresh(),
    today: () => today,
    now: () => NOW,
  });
});

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
});

const left = () =>
  monthSummaryOf(store.state, DEC, today)?.figures.leftToSpend ?? null;

describe("today's writes on the local store", () => {
  it("starts from the golden figure", () => {
    expect(left()).toBe(78565);
  });

  it("an expense saved offline moves the figure at once, and is told once", async () => {
    status = { ...status, state: "offline" };
    const id = "01939a00-0000-7000-8000-0000000c0001" as Id;
    const saved = await writes.saveTransaction(
      id,
      upsertBody({ date: today, lineId: null, amount: 1290 }),
    );
    expect(saved.queuedOffline).toBe(true);
    expect(left()).toBe(78565 - 1290);
    await writes.deleteTransaction(id);
    expect(left()).toBe(78565);
    await writes.undoDelete(id);
    expect(left()).toBe(78565 - 1290);
  });

  it("a save with sync off is never 'queued offline'", async () => {
    status = { ...status, state: "local" };
    const saved = await writes.saveTransaction(
      "01939a00-0000-7000-8000-0000000c0002" as Id,
      upsertBody({ date: today }),
    );
    expect(saved.queuedOffline).toBe(false);
  });

  it("validating early dates the transaction today; undo removes it", async () => {
    const { transactionId } = await writes.validateDue({
      lineId: X.lines.netflix,
      month: DEC,
      amount: 1799,
      accountId: X.accounts.compteCourant,
      date: "2026-12-28" as IsoDate,
    });
    const tx = store.state.get("transaction", transactionId);
    expect(tx?.date).toBe(today);
    await writes.undoValidate(transactionId);
    expect(store.state.get("transaction", transactionId)).toBeNull();
  });

  it("rechecks the occurrence on a second tap from a stale screen", async () => {
    const body = {
      lineId: X.lines.netflix,
      month: DEC,
      amount: 1799,
      accountId: X.accounts.compteCourant,
      date: today,
    };
    const { transactionId } = await writes.validateDue(body);
    await expect(writes.validateDue(body)).rejects.toThrow("déjà enregistrée");
    await expect(
      writes.skipDue({ lineId: body.lineId, month: DEC }),
    ).rejects.toThrow("déjà enregistrée");
    expect(
      store.state
        .all("transaction")
        .filter(
          (tx) =>
            tx.lineId === body.lineId &&
            tx.occurrenceMonth === DEC &&
            !tx.deletedAt,
        )
        .map((tx) => tx.id),
    ).toEqual([transactionId]);
  });

  it("a skip and its undo put the month's override back as it was", async () => {
    const before = store.state
      .all("lineOverride")
      .filter((o) => o.lineId === X.lines.netflix && o.month === DEC);
    const body = { lineId: X.lines.netflix, month: DEC };
    const receipt = await writes.skipDue(body);
    expect(receipt.previous).toBe(before[0]?.amount ?? null);
    await writes.undoSkip(receipt);
    const after = store.state
      .all("lineOverride")
      .filter((o) => o.lineId === X.lines.netflix && o.month === DEC);
    expect(after.map((o) => o.amount)).toEqual(before.map((o) => o.amount));
  });

  it("moving money works offline and undoes", async () => {
    status = { ...status, state: "offline" };
    const plan = () =>
      store.state
        .all("lineOverride")
        .filter((o) => o.month === DEC)
        .map((o) => [o.lineId, o.amount])
        .sort();
    const before = plan();
    const answer = await writes.moveMoney({
      month: DEC,
      fromLineId: X.lines.courses,
      toLineId: X.lines.cadeaux,
      amount: 1000,
    });
    expect(plan()).not.toEqual(before);
    await writes.undoMove(answer.previous);
    expect(plan()).toEqual(before);
  });

  it("a move sent twice with its sheet's id moves once, and the second answer still undoes it (R2)", async () => {
    const plan = () =>
      store.state
        .all("lineOverride")
        .filter((o) => o.month === DEC)
        .map((o) => [o.lineId, o.amount])
        .sort();
    const before = plan();
    const body = {
      id: "01939a00-0000-7000-8000-0000000cd001" as Id,
      month: DEC,
      fromLineId: X.lines.courses,
      toLineId: X.lines.cadeaux,
      amount: 1000,
    };
    await writes.moveMoney(body);
    const moved = plan();
    const again = await writes.moveMoney(body);
    expect(plan()).toEqual(moved);
    await writes.undoMove(again.previous);
    expect(plan()).toEqual(before);
  });

  it("a refusal is an ApiError with the command's message", async () => {
    await expect(
      writes.deleteTransaction("01939a00-0000-7000-8000-0000000cffff" as Id),
    ).rejects.toMatchObject({ code: "not_found", status: 404 });
    await expect(
      writes.deleteTransaction("01939a00-0000-7000-8000-0000000cffff" as Id),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it("assigning a line to a hors plan expense, and its undo", async () => {
    const id = "01939a00-0000-7000-8000-0000000c0003" as Id;
    await writes.saveTransaction(
      id,
      upsertBody({ date: today, lineId: null, tags: ["Chat"] }),
    );
    const { previous } = await writes.assignLine(id, X.lines.animaux);
    expect(previous.lineId).toBeNull();
    expect(previous.tags).toEqual(["Chat"]);
    expect(store.state.get("transaction", id)?.lineId).toBe(X.lines.animaux);
    await writes.undoAssign(id, previous);
    expect(store.state.get("transaction", id)?.lineId).toBeNull();
  });

  it("_Laisser hors plan_ is remembered (D14), and its undo forgets it", async () => {
    const id = "01939a00-0000-7000-8000-0000000c0004" as Id;
    await writes.saveTransaction(id, upsertBody({ date: today, lineId: null }));
    const kept = () =>
      store.state.all("unplannedKept").some((k) => k.transactionId === id);
    await writes.keepUnplanned(id);
    expect(kept()).toBe(true);
    expect(store.state.get("transaction", id)?.lineId).toBeNull();
    await writes.unkeepUnplanned(id);
    expect(kept()).toBe(false);
  });

  it("_C’est fait_ on a pending transfer dates it today at the latest; undo reopens the row", async () => {
    const pending = store.state
      .all("pendingTransfer")
      .find((p) => p.doneAt === null);
    if (!pending) throw new Error("the world has a pending transfer");
    await expect(
      writes.markTransferDone(pending.id, today, pending.amount + 1),
    ).rejects.toMatchObject({ status: 409 });
    expect(store.state.get("pendingTransfer", pending.id)?.doneAt).toBeNull();
    const { transactionId } = await writes.markTransferDone(
      pending.id,
      "2026-12-30" as IsoDate,
      pending.amount,
    );
    expect(store.state.get("transaction", transactionId)?.date).toBe(today);
    expect(
      store.state.get("pendingTransfer", pending.id)?.doneAt,
    ).not.toBeNull();
    await writes.undoTransferDone(transactionId);
    expect(store.state.get("pendingTransfer", pending.id)?.doneAt).toBeNull();
  });

  it("_Corriger le solde_ offline: an adjustment for the gap, none for the same balance", async () => {
    status = { ...status, state: "offline" };
    const balance = () =>
      store.state.get("account", X.accounts.compteCourant)?.checkedOn;
    const same = await writes.correctBalance(X.accounts.compteCourant, 148235);
    expect(same.transactionId).toBeNull();
    expect(balance()).toBe(today);
    const gap = await writes.correctBalance(X.accounts.compteCourant, 148000);
    const adjustment = gap.transactionId
      ? store.state.get("transaction", gap.transactionId)
      : null;
    // The account holds 2,35 € less than Pocket thought: a signed adjustment.
    expect(adjustment?.amount).toBe(-235);
  });

  it("closes and reopens a month on the local-only phone", async () => {
    status = { ...status, state: "local" };
    const closed = await writes.closeMonth("2026-11" as MonthKey, null);
    expect(closed.close.month).toBe("2026-11");
    const reopened = await writes.reopenMonth("2026-11" as MonthKey);
    expect(reopened.close.reopenedAt).not.toBeNull();
  });
});

describe("month changes in the write queue", () => {
  const month = "2026-11" as MonthKey;
  const offline = {
    status: 503,
    code: "offline",
    message: "Disponible en ligne",
  };

  it.each(["close", "reopen"])(
    "refuses %s after an edit queued while the status still reports an empty outbox",
    async (action) => {
      await syncFixture();
      if (action === "close") {
        await writes.reopenMonth(month);
        await syncFixture();
      }
      expect(await writes.caughtUp()).toBe(true);
      const before = store.state.all("monthClose");
      const count = writes.ownWrites();
      const edit = store.run({ type: "checkIn.done", body: { week: today } });
      const attempt =
        action === "close"
          ? writes.closeMonth(month, { kind: "carry" })
          : writes.reopenMonth(month);
      expect(await edit).toHaveProperty("writes.0");
      await expect(attempt).rejects.toMatchObject(offline);
      expect(store.state.all("monthClose")).toEqual(before);
      expect(writes.ownWrites()).toBe(count);
    },
  );

  it("uses the current corrected clock and sync state, including the 30 second boundary", async () => {
    await syncFixture();
    const offset = 360_000;
    await store.setClockOffset(offset);
    const stamp = new Date(NOW + offset - CAUGHT_UP_MS).toISOString();
    status = { ...status, lastSyncedAt: stamp };
    expect(await writes.caughtUp()).toBe(true);
    const pending = writes.reopenMonth(month);
    status = { ...status, state: "expired" };
    await expect(pending).rejects.toMatchObject(offline);
    status = {
      ...status,
      state: "idle",
      lastSyncedAt: new Date(Date.parse(stamp) - 1).toISOString(),
    };
    await expect(writes.reopenMonth(month)).rejects.toMatchObject(offline);
    status = { ...status, lastSyncedAt: stamp };
    const result = await writes.reopenMonth(month);
    expect(result.close.reopenedAt).not.toBeNull();
    expect(writes.ownWrites()).toBe(1);
    await syncFixture();
    status = { ...status, lastSyncedAt: stamp };
    const closed = await writes.closeMonth(month, { kind: "carry" });
    expect(closed.close.reopenedAt).toBeNull();
    expect(writes.ownWrites()).toBe(2);
  });
});

describe("caughtUp (the close with Cloud Sync on)", () => {
  const fresh = new Date(NOW - 1000).toISOString();

  it("always with sync off, even offline", async () => {
    status = { ...status, state: "local" };
    refresh = () => Promise.reject(new Error("offline"));
    expect(await writes.caughtUp()).toBe(true);
  });

  it("once a sync has just sent everything and pulled", async () => {
    refresh = async () => {
      status = { ...status, lastSyncedAt: fresh };
    };
    expect(await writes.caughtUp()).toBe(true);
  });

  it("not when the sync fails (offline), leaves rows unsent, or the pull is old", async () => {
    refresh = () => Promise.reject(new Error("offline"));
    expect(await writes.caughtUp()).toBe(false);
    refresh = async () => {
      status = { ...status, lastSyncedAt: fresh, outbox: 2 };
    };
    expect(await writes.caughtUp()).toBe(false);
    refresh = async () => {
      status = {
        ...status,
        outbox: 0,
        lastSyncedAt: new Date(NOW - 60_000).toISOString(),
      };
    };
    expect(await writes.caughtUp()).toBe(false);
    refresh = async () => {
      status = { ...status, state: "syncOff", lastSyncedAt: fresh };
    };
    expect(await writes.caughtUp()).toBe(false);
  });
});

describe("caughtUp with the relay unreachable", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("gives up after CAUGHT_UP_WAIT_MS: not caught up, never an endless wait", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    refresh = () => new Promise<void>(() => {});
    let answer: boolean | null = null;
    void writes.caughtUp().then((a) => {
      answer = a;
    });
    await vi.advanceTimersByTimeAsync(CAUGHT_UP_WAIT_MS - 1);
    expect(answer).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(answer).toBe(false);
  });
});

describe("caughtUp with a corrected clock", () => {
  // The store stamps its last pull with the corrected clock (wall + offset).
  const SIX_MIN = 6 * 60_000;

  it("counts a fresh pull when the phone's clock is 6 min behind the relay", async () => {
    await store.setClockOffset(SIX_MIN);
    refresh = async () => {
      status = {
        ...status,
        lastSyncedAt: new Date(NOW + SIX_MIN - 1000).toISOString(),
      };
    };
    expect(await writes.caughtUp()).toBe(true);
  });

  it("counts a fresh pull when the phone's clock is 6 min ahead", async () => {
    await store.setClockOffset(-SIX_MIN);
    refresh = async () => {
      status = {
        ...status,
        lastSyncedAt: new Date(NOW - SIX_MIN - 1000).toISOString(),
      };
    };
    expect(await writes.caughtUp()).toBe(true);
  });

  it("still not an old pull on the corrected clock", async () => {
    await store.setClockOffset(SIX_MIN);
    refresh = async () => {
      status = { ...status, lastSyncedAt: new Date(NOW - 1000).toISOString() };
    };
    expect(await writes.caughtUp()).toBe(false);
  });
});

describe("ownWrites (the hero rolls on this phone's writes)", () => {
  const hero = (): HeroState => ({
    month: DEC,
    amount: left() ?? 0,
    key: String(writes.ownWrites()),
  });

  it("an expense saved here rolls the hero; a change from the sync fades it", async () => {
    const before = hero();
    await writes.saveTransaction(
      "01939a00-0000-7000-8000-0000000c0101" as Id,
      upsertBody({ date: today, lineId: null, amount: 2500 }),
    );
    const afterAdd = hero();
    expect(afterAdd.amount).toBe(before.amount - 2500);
    expect(heroChange(before, afterAdd)).toBe("roll");

    // A row the sync brings (not through the phone's writes).
    await store.run({
      type: "transaction.upsert",
      id: "01939a00-0000-7000-8000-0000000c0102" as Id,
      body: upsertBody({ date: today, lineId: null, amount: 1000 }),
    });
    const afterSync = hero();
    expect(heroChange(afterAdd, afterSync)).toBe("fade");
  });

  it("is already counted when the store tells the screens of the write", async () => {
    let seen: number | null = null;
    const stop = store.subscribe(() => {
      seen = writes.ownWrites();
    });
    stops.push(stop);
    const before = writes.ownWrites();
    await writes.deleteTransaction(X.transactions.carburant);
    expect(seen).toBe(before + 1);
  });

  it("isn't counted yet when a change queued before it is told (a pull, an automatic entry)", async () => {
    const seen: number[] = [];
    const stop = store.subscribe(() => {
      seen.push(writes.ownWrites());
    });
    stops.push(stop);
    const before = writes.ownWrites();
    // Queued first, not through the phone's writes: it lands first.
    const other = store.run({
      type: "transaction.upsert",
      id: "01939a00-0000-7000-8000-0000000c0103" as Id,
      body: upsertBody({ date: today, lineId: null, amount: 1000 }),
    });
    const mine = writes.saveTransaction(
      "01939a00-0000-7000-8000-0000000c0104" as Id,
      upsertBody({ date: today, lineId: null, amount: 2500 }),
    );
    await Promise.all([other, mine]);
    // The other change faded with the old count; this phone's rolled.
    expect(seen).toEqual([before, before + 1]);
  });

  it("a refused write doesn't count", async () => {
    const before = writes.ownWrites();
    await expect(
      writes.deleteTransaction("01939a00-0000-7000-8000-0000000cdead" as Id),
    ).rejects.toBeInstanceOf(ApiError);
    expect(writes.ownWrites()).toBe(before);
  });
});

describe("own-change (rows move on this phone's writes, and only fade on a sync)", () => {
  /** What the screens read as the store tells them of each change. */
  const told: boolean[] = [];
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    told.length = 0;
    stops.push(
      store.subscribe(() => {
        told.push(ownChangeNow());
      }),
      () => {
        vi.runAllTimers();
        vi.useRealTimers();
      },
    );
  });
  /** The screens have drawn the last change. */
  const drawn = () => vi.advanceTimersByTime(100);
  const id = "01939a00-0000-7000-8000-0000000c0201" as Id;
  const expense = () =>
    upsertBody({ date: today, lineId: null, amount: 2500 });

  it("a tap and its undo are the person's own", async () => {
    await writes.saveTransaction(id, expense());
    drawn();
    expect(ownChangeNow()).toBe(false);
    await writes.deleteTransaction(id);
    expect(told).toEqual([true, true]);
  });

  it("a refused write moves nothing", async () => {
    await expect(writes.deleteTransaction(id)).rejects.toBeInstanceOf(ApiError);
    expect(told).toEqual([]);
    expect(ownChangeNow()).toBe(false);
  });

  it("a pull and an automatic entry are nobody's", async () => {
    await syncFixture();
    drawn();
    told.length = 0;
    await store.run({ type: "transaction.upsert", id, body: expense() });
    await syncFixture();
    expect(told.length).toBeGreaterThan(0);
    expect(told).not.toContain(true);
  });
});
