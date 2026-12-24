// The web's sync runner (design §7.2): push the outbox, then pull every page,
// with the phone's backoff; clock_skew corrects the offset and retries once.
import {
  ApiError,
  base64urlToBytes,
  type CommandInput,
  deriveKeys,
  hexToBytes,
  type Id,
  type IsoDate,
  LocalStore,
  POCKET_TIME_ZONE,
  type SealedRow,
  SYNC_BATCH_MAX,
  todayIn,
  webCryptoProvider,
} from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { IndexedDbAdapter } from "./adapter";
import { sealedWorld } from "./seed";
import {
  BACKOFF_MS,
  firstPullDone,
  type RelayClient,
  SyncRunner,
  type SyncStatus,
  type SyncTarget,
} from "./sync";
import { FakeRelay } from "./testing";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = CRYPTO_VECTORS.pocketId as Id;
const NOW = Date.parse("2026-12-13T10:00:00.000Z");

const network = () => new ApiError(0, "network", "Serveur injoignable");

/** Timers a test steps by hand. */
class Clock {
  now = NOW;
  timers: { at: number; fn: () => void; id: number }[] = [];
  private ids = 0;
  setTimeout = (fn: () => void, ms: number) => {
    const id = ++this.ids;
    this.timers.push({ at: this.now + ms, fn, id });
    return id;
  };
  clearTimeout = (id: unknown) => {
    this.timers = this.timers.filter((t) => t.id !== id);
  };
  /** The delays of the timers pending now. */
  pending() {
    return this.timers.map((t) => t.at - this.now);
  }
  fire() {
    const due = this.timers.sort((a, b) => a.at - b.at).shift();
    if (!due) throw new Error("no timer");
    this.now = due.at;
    due.fn();
  }
}

let n = 0;
const nextId = () =>
  `0193a5b2-7c00-7000-8000-${String(++n).padStart(12, "0")}` as Id;

async function device(deviceId: string, clock: Clock) {
  const keys = await deriveKeys(
    provider,
    hexToBytes(CRYPTO_VECTORS.dataKey),
    1,
  );
  const store = await LocalStore.open(
    new IndexedDbAdapter(POCKET, {
      indexedDB: new IDBFactory(),
      keyRange: IDBKeyRange,
    }),
    provider,
    keys,
    {
      pocketId: POCKET,
      deviceId: deviceId as Id,
      wallMs: () => clock.now,
      today: () => "2026-12-13" as IsoDate,
      newId: nextId,
    },
  );
  return { store, keys };
}

const expense = (
  id: Id,
  amount: number,
): Extract<CommandInput, { type: "transaction.upsert" }> => ({
  type: "transaction.upsert",
  id,
  body: {
    type: "expense",
    amount,
    date: "2026-12-12" as IsoDate,
    accountId: X.accounts.compteCourant,
    lineId: X.lines.courses,
    tags: [],
  },
});

async function setup() {
  const clock = new Clock();
  const relay = new FakeRelay();
  const a = await device("0193a5b2-7c00-7000-8000-0000000000a1", clock);
  await relay.seed(await sealedWorld(provider, a.keys, POCKET));
  const b = await device("0193a5b2-7c00-7000-8000-0000000000b1", clock);
  const runner = (store: LocalStore) =>
    new SyncRunner(store, {
      client: relay,
      wallMs: () => clock.now,
      today: () => "2026-12-13" as IsoDate,
      timers: clock,
    });
  return { clock, relay, a: a.store, b: b.store, runner };
}

describe("SyncRunner", () => {
  it("pushes the outbox then pulls every page: two devices converge", async () => {
    const { relay, a, b, runner } = await setup();
    relay.pageSize = 7;
    const ra = runner(a);
    expect((await ra.syncNow()).state).toBe("idle");
    expect(a.state.all("transaction").length).toBeGreaterThan(0);

    const id = nextId();
    await a.run(expense(id, 4200));
    await ra.syncNow();
    expect(a.pending(100)).toEqual([]);

    const status = await runner(b).syncNow();
    expect(status.state).toBe("idle");
    expect(status.lastSyncedAt).toBe(new Date(NOW).toISOString());
    expect(b.state.get("transaction", id)?.amount).toBe(4200);
    expect(b.state.all("transaction")).toEqual(a.state.all("transaction"));
    expect(b.cursor).toBe(relay.seq);
  });

  it("holds the push while a new Pocket's first envelope isn't on the relay; the pull still runs, and nothing loops", async () => {
    const { clock, relay, a } = await setup();
    let held = true;
    const ra = new SyncRunner(a, {
      client: relay,
      wallMs: () => clock.now,
      today: () => "2026-12-13" as IsoDate,
      timers: clock,
      holdPush: () => held,
    });
    await ra.syncNow();
    await a.run(expense(nextId(), 4200));
    const status = await ra.syncNow();
    expect(relay.pushes).toHaveLength(0);
    expect(status.state).toBe("idle");
    expect(status.unsent).toBeGreaterThan(0);
    expect(status.pulled).toBe(true);

    held = false;
    const sent = await ra.syncNow();
    expect(relay.pushes).toHaveLength(1);
    expect(sent.unsent).toBe(0);
  });

  it("clock_skew: corrects the offset from the server's time and retries once", async () => {
    const { clock, relay, a, runner } = await setup();
    const ra = runner(a);
    await ra.syncNow();
    await a.run(expense(nextId(), 100));
    const serverTime = new Date(clock.now - 60 * 60_000).toISOString();
    relay.failPush = [new ApiError(409, "clock_skew", "", { serverTime })];
    const status = await ra.syncNow();
    expect(status.state).toBe("idle");
    expect(a.meta.clockOffsetMs).toBe(-60 * 60_000);
    expect(a.pending(100)).toEqual([]);
  });

  it("uses the relay Date even if the body fails and no pull completes", async () => {
    const { clock, relay, a } = await setup();
    clock.now += 95 * 86400000;
    relay.failPull = [network()];
    const r = new SyncRunner(a, {
      client: relay,
      wallMs: () => clock.now,
      today: (ms) => todayIn(POCKET_TIME_ZONE, new Date(ms)),
      timers: clock,
      lastServerDate: () => ({
        date: new Date(NOW).toUTCString(),
        receivedAtMs: clock.now,
      }),
    });
    try {
      expect((await r.syncNow()).state).toBe("offline");
      expect(clock.now + a.meta.clockOffsetMs).toBe(NOW);
    } finally {
      r.stop();
    }
  });

  it("a slow first header is not a failed pull, even after the offline indicator", async () => {
    const { clock, relay, a } = await setup();
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const pull = relay.syncPull.bind(relay);
    relay.syncPull = async (args) => {
      await pending;
      return pull(args);
    };
    clock.now += 95 * 86400000;
    let date: string | null = null;
    const runner = new SyncRunner(a, {
      client: relay,
      wallMs: () => clock.now,
      today: (ms) => todayIn(POCKET_TIME_ZONE, new Date(ms)),
      timers: clock,
      lastServerDate: () => (date ? { date, receivedAtMs: 0 } : null),
      monoNow: () => 0,
    });
    try {
      runner.request();
      let done = false;
      const wait = runner.beforeAutomatic().then(() => {
        done = true;
      });
      clock.fire();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(done).toBe(false);
      date = new Date(NOW).toUTCString();
      clock.fire();
      await wait;
      expect(clock.now + a.meta.clockOffsetMs).toBe(NOW);
      expect(clock.pending()).toEqual([]);
    } finally {
      release();
      runner.stop();
    }
  });

  it("bounds the wait for a stalled response and rechecks the Date again on focus", async () => {
    const { clock, relay, a } = await setup();
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const pull = relay.syncPull.bind(relay);
    relay.syncPull = async (args) => {
      await pending;
      return pull(args);
    };
    clock.now += 95 * 86400000;
    const r = new SyncRunner(a, {
      client: relay,
      wallMs: () => clock.now,
      today: (ms) => todayIn(POCKET_TIME_ZONE, new Date(ms)),
      timers: clock,
      lastServerDate: () => ({
        date: new Date(NOW).toUTCString(),
        receivedAtMs: 0,
      }),
      monoNow: () => 0,
    });
    try {
      r.request();
      const wait = r.beforeAutomatic();
      expect(clock.pending()).toEqual([10000]);
      clock.fire();
      await wait;
      expect(clock.now + a.meta.clockOffsetMs).toBe(NOW);
      release();
      await r.settled();
      clock.now += 95 * 86400000;
      await r.beforeAutomatic();
      expect(clock.now + a.meta.clockOffsetMs).toBe(NOW);
      expect(clock.pending()).toEqual([]);
    } finally {
      release();
      r.stop();
    }
  });

  it("a browser set to 2030 with nothing to push: the relay's Date corrects the clock, and a recent tombstone keeps its data (R5)", async () => {
    const { clock, relay, a } = await setup();
    const id = nextId();
    const at2030 = Date.parse("2030-06-15T10:00:00.000Z");
    // Today in Paris at the clock it is given; the raw wall clock otherwise.
    const today = (ms: number = clock.now) =>
      todayIn(POCKET_TIME_ZONE, new Date(ms));
    const serverAt = { ms: NOW, receivedAt: NOW };
    const ra = new SyncRunner(a, {
      client: relay,
      wallMs: () => clock.now,
      today,
      timers: clock,
      lastServerDate: () => ({
        date: new Date(serverAt.ms).toUTCString(),
        receivedAtMs: serverAt.receivedAt,
      }),
      monoNow: () => serverAt.receivedAt,
    });
    await ra.syncNow();
    await a.run(expense(id, 4200));
    await a.run({ type: "transaction.delete", id } as CommandInput);
    await ra.syncNow();
    expect(a.state.get("transaction", id)).toBeNull();

    clock.now = at2030;
    const wipe = vi.spyOn(a, "wipeTombstoneData");
    const status = await ra.syncNow();
    expect(status.state).toBe("idle");
    expect(Math.abs(a.meta.clockOffsetMs - (NOW - at2030))).toBeLessThan(1_000);
    expect(wipe.mock.calls.map((c) => c[0])).toEqual(["2026-12-13"]);
    expect(a.state.record("transaction", id)?.data).not.toBeNull();
  });

  it("clock_skew then a failed pull: the first pull stays done (review nit: no skeletons, settings writes kept)", async () => {
    const { clock, relay, a, runner } = await setup();
    const ra = runner(a);
    await ra.syncNow();
    await a.run(expense(nextId(), 100));
    const serverTime = new Date(clock.now - 60 * 60_000).toISOString();
    relay.failPush = [new ApiError(409, "clock_skew", "", { serverTime })];
    relay.failPull = [network()];
    const status = await ra.syncNow();
    expect(status.state).toBe("offline");
    expect(status.lastPulledAt).toBeNull();
    expect(firstPullDone(status)).toBe(true);
    // And at the next launch, before any pull.
    expect(firstPullDone(runner(a).status)).toBe(true);
  });

  it("clock_skew twice in a row: stops, with the write kept for later", async () => {
    const { clock, relay, a, runner } = await setup();
    const ra = runner(a);
    await ra.syncNow();
    await a.run(expense(nextId(), 100));
    const skew = () =>
      new ApiError(409, "clock_skew", "", {
        serverTime: new Date(clock.now).toISOString(),
      });
    relay.failPush = [skew(), skew()];
    const status = await ra.syncNow();
    expect(status.state).toBe("failed");
    expect(status.error).toBe("clock_skew");
    expect(a.pending(100)).toHaveLength(1);
  });

  it("sync_off: stops pushing, keeps the outbox, and schedules no retry", async () => {
    const { clock, relay, a, runner } = await setup();
    const ra = runner(a);
    await ra.syncNow();
    await a.run(expense(nextId(), 100));
    relay.failPush = [
      new ApiError(409, "sync_off", "Synchronisation désactivée"),
    ];
    const status = await ra.syncNow();
    expect(status.state).toBe("off");
    expect(a.pending(100)).toHaveLength(1);
    expect(clock.pending()).toEqual([]);
  });

  it("a push whose answer is lost is sent again, the same rows, then acknowledged", async () => {
    const { relay, a, runner } = await setup();
    const ra = runner(a);
    await ra.syncNow();
    await a.run(expense(nextId(), 100));
    relay.dropPushAnswer = 1;
    expect((await ra.syncNow()).state).toBe("offline");
    const seq = relay.seq;
    expect(a.pending(100)).toHaveLength(1);

    expect((await ra.syncNow()).state).toBe("idle");
    expect(relay.pushes.at(-1)).toEqual(relay.pushes.at(-2));
    expect(relay.seq).toBe(seq);
    expect(a.pending(100)).toEqual([]);
  });

  it("a pull cut mid-page resumes from the saved cursor", async () => {
    const { relay, b, runner } = await setup();
    relay.pageSize = 10;
    relay.failPull = [null, network()];
    const rb = runner(b);
    expect((await rb.syncNow()).state).toBe("offline");
    expect(b.cursor).toBe(10);
    expect((await rb.syncNow()).state).toBe("idle");
    expect(b.cursor).toBe(relay.seq);
    const total = relay.rows.size;
    const records = ["settings", "account", "line", "transaction"] as const;
    expect(records.some((k) => b.state.all(k).length === 0)).toBe(false);
    expect(total).toBe(relay.seq);
  });

  it("retries after 5 s, 30 s, then every 2 min; a success resets the backoff", async () => {
    const { clock, relay, b, runner } = await setup();
    relay.failPull = [network(), network(), network(), network()];
    const rb = runner(b);
    await rb.syncNow();
    expect(clock.pending()).toEqual([BACKOFF_MS[0]]);
    expect(BACKOFF_MS).toEqual([5_000, 30_000, 120_000]);
    clock.fire();
    await rb.settled();
    expect(clock.pending()).toEqual([30_000]);
    clock.fire();
    await rb.settled();
    expect(clock.pending()).toEqual([120_000]);
    clock.fire();
    await rb.settled();
    expect(clock.pending()).toEqual([120_000]);
    clock.fire();
    await rb.settled();
    expect(rb.status.state).toBe("idle");
    expect(clock.pending()).toEqual([]);
  });

  it("an edit that waited for a row goes in the sync that pulled it; one still waiting asks for no other", async () => {
    const { clock, relay, a, runner } = await setup();
    const ra = runner(a);
    await ra.syncNow();
    let waits = true;
    const real = Object.getOwnPropertyDescriptor(
      LocalStore.prototype,
      "toSend",
    )?.get;
    Object.defineProperty(a, "toSend", {
      get: () => (waits ? 0 : real?.call(a)),
    });
    const pending = a.pending.bind(a);
    a.pending = (limit) => (waits ? [] : pending(limit));
    const answer = relay.syncPull.bind(relay);
    const push = vi.spyOn(relay, "syncPush");
    const pull = vi.spyOn(relay, "syncPull");
    await a.run(expense(nextId(), 444));
    const unsent = a.outboxCount;
    expect(unsent).toBeGreaterThan(0);

    // Still waiting at the end: counted, not sent, and nothing loops.
    expect(await ra.syncNow()).toMatchObject({ state: "idle", unsent });
    expect(push).not.toHaveBeenCalled();
    expect(pull).toHaveBeenCalledTimes(1);
    expect(clock.pending().filter((ms) => ms < 60_000)).toEqual([]);

    // The pull brings what it waited for.
    pull.mockImplementation(async (...args) => {
      const page = await answer(...args);
      waits = false;
      return page;
    });
    expect(await ra.syncNow()).toMatchObject({ state: "idle", unsent: 0 });
    expect(push).toHaveBeenCalledTimes(1);
    expect(a.outboxCount).toBe(0);
  });

  it("a signed-out session stops syncing without a retry", async () => {
    const { clock, relay, b, runner } = await setup();
    relay.failPull = [new ApiError(401, "unauthorized", "")];
    const status = await runner(b).syncNow();
    expect(status.state).toBe("signedOut");
    expect(clock.pending()).toEqual([]);
  });

  it("request() during a sync runs one more sync after it, not two", async () => {
    const { relay, a, runner } = await setup();
    const ra = runner(a);
    await ra.syncNow();
    const pulls = relay.pushes.length;
    await a.run(expense(nextId(), 100));
    ra.request();
    ra.request();
    ra.request();
    await ra.settled();
    expect(relay.pushes.length).toBe(pulls + 1);
    expect(a.pending(100)).toEqual([]);
  });

  it("sends the rows as base64url, as the relay's contract says", async () => {
    const { relay, a, runner } = await setup();
    await a.run(expense(nextId(), 100));
    const [row] = a.pending(100);
    await runner(a).syncNow();
    const [sent] = relay.pushes[0] ?? [];
    expect(sent && base64urlToBytes(sent.slot)).toEqual(row?.slot);
    expect(sent?.hlc).toBe(row?.hlc);
  });

  it("an outbox longer than one sync's pushes: no lastSyncedAt until it is empty, and a follow-up sync sends the rest", async () => {
    const clock = new Clock();
    // More rows than MAX_PUSHES (50) batches of SYNC_BATCH_MAX hold.
    let outbox: SealedRow[] = Array.from(
      { length: 50 * SYNC_BATCH_MAX + 30 },
      (_, i) => ({
        slot: new Uint8Array(16).fill(i % 256),
        epoch: 1,
        hlc: `hlc-${String(i).padStart(6, "0")}`,
        blob: new Uint8Array(32),
      }),
    );
    const target = {
      pending: (max: number) => outbox.slice(0, max),
      acknowledge: async (slots: Uint8Array[]) => {
        outbox = outbox.slice(slots.length);
      },
      applyPulled: async () => {},
      cursor: 0,
      setClockOffset: async () => {},
      wipeTombstoneData: async () => {},
      quarantineCount: 0,
      firstPullDone: false,
      get outboxCount() {
        return outbox.length;
      },
      meta: { lastPulledAt: null },
    } as unknown as SyncTarget;
    let pushes = 0;
    let pulls = 0;
    const client = {
      syncPush: async () => {
        pushes++;
        return { superseded: [] };
      },
      syncPull: async () => {
        pulls++;
        return { records: [], seq: 0, more: false };
      },
    } as unknown as RelayClient;
    const seen: { status: SyncStatus; left: number }[] = [];
    const runner = new SyncRunner(target, {
      client,
      wallMs: () => clock.now,
      today: () => "2026-12-13" as IsoDate,
      timers: clock,
      onStatus: (status) => seen.push({ status, left: outbox.length }),
    });

    runner.request();
    await runner.settled();
    // Every pushed row: 50 pushes, a pull, then the follow-up's push and pull.
    expect(outbox).toEqual([]);
    expect(pushes).toBe(51);
    expect(pulls).toBe(2);
    expect(runner.status.state).toBe("idle");
    expect(runner.status.lastSyncedAt).toBe(new Date(NOW).toISOString());
    // lastSyncedAt only ever says a sync that pushed everything.
    for (const { status, left } of seen) {
      if (status.lastSyncedAt !== null) expect(left).toBe(0);
    }
    expect(clock.pending()).toEqual([]);
  });

  it("reports the store's last complete pull: none while a first pull is cut, then read from the store at every launch", async () => {
    const { relay, b, runner } = await setup();
    relay.pageSize = 10;
    relay.failPull = [null, network()];
    const rb = runner(b);
    expect(rb.status.lastPulledAt).toBeNull();
    expect(firstPullDone(rb.status)).toBe(false);
    const cut = await rb.syncNow();
    expect(b.cursor).toBe(10);
    expect(cut.lastPulledAt).toBeNull();
    expect(firstPullDone(cut)).toBe(false);
    const done = await rb.syncNow();
    expect(done.lastPulledAt).toBe(new Date(NOW).toISOString());
    expect(firstPullDone(done)).toBe(true);
    // A new launch: the runner starts with no sync of its own, but the
    // store remembers its pull.
    const next = runner(b);
    expect(next.status.lastSyncedAt).toBeNull();
    expect(next.status.lastPulledAt).toBe(new Date(NOW).toISOString());
    expect(firstPullDone(next.status)).toBe(true);
  });

  it("counts the outbox's rows: a write, then a push that took them; refresh() says a write at once", async () => {
    const { relay, a, runner } = await setup();
    const ra = runner(a);
    await ra.syncNow();
    expect(ra.status.unsent).toBe(0);
    const seen: number[] = [];
    const rb = new SyncRunner(a, {
      client: relay,
      wallMs: () => NOW,
      today: () => "2026-12-13" as IsoDate,
      onStatus: (s) => seen.push(s.unsent),
    });
    await a.run(expense(nextId(), 500));
    rb.refresh();
    expect(rb.status.unsent).toBe(1);
    expect(seen).toEqual([1]);
    rb.refresh(); // nothing changed: nothing published
    expect(seen).toEqual([1]);
    relay.failPush = [network()];
    expect((await rb.syncNow()).unsent).toBe(1);
    expect((await rb.syncNow()).unsent).toBe(0);
  });

  it("a paged pull says how far it is (the first sync's bar), then no progress once done", async () => {
    const { relay, b } = await setup();
    relay.pageSize = 10;
    const seen: (number | null)[] = [];
    const rb = new SyncRunner(b, {
      client: relay,
      wallMs: () => NOW,
      today: () => "2026-12-13" as IsoDate,
      onStatus: (s) => seen.push(s.progress),
    });
    expect(rb.status.progress).toBeNull();
    const done = await rb.syncNow();
    const during = seen.filter((p): p is number => p !== null);
    expect(during.length).toBeGreaterThan(1);
    expect(during[0]).toBe(0);
    for (let i = 1; i < during.length; i++) {
      expect(during[i]).toBeGreaterThan(during[i - 1] as number);
    }
    expect(during.at(-1)).toBeLessThan(1);
    expect(done.progress).toBeNull();
  });

  it("a relay that sends no head: no progress, the pull as before", async () => {
    const { relay, b } = await setup();
    relay.pageSize = 10;
    relay.sendsHead = false;
    const seen: (number | null)[] = [];
    const sub = new SyncRunner(b, {
      client: relay,
      wallMs: () => NOW,
      today: () => "2026-12-13" as IsoDate,
      onStatus: (s) => seen.push(s.progress),
    });
    await sub.syncNow();
    expect(seen.every((p) => p === null)).toBe(true);
    expect(firstPullDone(sub.status)).toBe(true);
  });

  it("firstPullDone: sync off (local only) counts as pulled; no status, or offline before a pull, doesn't", () => {
    const status = (patch: Partial<SyncStatus>): SyncStatus => ({
      state: "idle",
      lastSyncedAt: null,
      lastPulledAt: null,
      quarantine: 0,
      unsent: 0,
      pulled: false,
      progress: null,
      error: null,
      ...patch,
    });
    expect(firstPullDone(null)).toBe(false);
    expect(firstPullDone(status({ state: "off" }))).toBe(true);
    expect(firstPullDone(status({ state: "offline" }))).toBe(false);
    expect(
      firstPullDone(status({ lastSyncedAt: "2026-12-13T10:00:00.000Z" })),
    ).toBe(false);
    expect(
      firstPullDone(
        status({ state: "offline", lastPulledAt: "2026-12-13T10:00:00.000Z" }),
      ),
    ).toBe(true);
  });
});

it("splits large valid records by encoded request size and acknowledges only the sent prefix", async () => {
  const { a, runner, relay } = await setup();
  const r = runner(a);
  await r.syncNow();
  const queue = Array.from({ length: 100 }, (_, i) => ({
    slot: new Uint8Array(16).fill(i),
    epoch: 1,
    hlc: `1797160000000-0000-${nextId()}`,
    blob: new Uint8Array(9 * 1024),
  }));
  vi.spyOn(a, "pending").mockImplementation((n) => queue.slice(0, n));
  const sent: number[] = [];
  vi.spyOn(relay, "syncPush").mockImplementation(async ({ body }) => {
    expect(JSON.stringify(body).length).toBeLessThanOrEqual(1048576);
    sent.push(body.records.length);
    return { seq: 0, superseded: [] };
  });
  vi.spyOn(a, "acknowledge").mockImplementation(async (slots) => {
    expect(slots.length).toBe(sent.at(-1));
    queue.splice(0, slots.length);
  });
  expect((await r.syncNow()).state).toBe("idle");
  expect(sent.length).toBeGreaterThan(1);
  expect(queue).toHaveLength(0);
});

it("repairs a restored relay even when a pending push masks the rewind, including a deletion", async () => {
  const { a, b, relay, runner } = await setup();
  const r = runner(a);
  await r.syncNow();
  const id = nextId();
  await a.run(expense(id, 4321));
  await r.syncNow();
  const backup = new Map(relay.rows);
  const seq = relay.seq;
  await a.run({ type: "transaction.delete", id });
  await r.syncNow();
  const old = a.cursor;
  relay.rows = backup;
  relay.seq = seq;
  const fresh = nextId();
  await a.run(expense(fresh, 1234));
  const read = relay.syncPull.bind(relay);
  let first = true;
  vi.spyOn(relay, "syncPull").mockImplementation(async (args) => {
    if (first) {
      first = false;
      expect(relay.seq).toBeGreaterThanOrEqual(old);
      return {
        ...(await read({ query: { after: 0 } })),
        receipt: "repaired",
        replay: true,
      };
    }
    return { ...(await read(args)), receipt: "repaired" };
  });
  expect((await r.syncNow()).state).toBe("idle");
  expect(a.outboxCount).toBe(0);
  expect((await runner(b).syncNow()).state).toBe("idle");
  expect(b.state.record("transaction", id)?.deletedAt).toBeTruthy();
  expect(b.state.get("transaction", fresh)?.amount).toBe(1234);
  expect(b.state.records("transaction")).toEqual(
    a.state.records("transaction"),
  );
});

describe("the key shown before anything that needs it (POST devices/key)", () => {
  async function keyed({ empty = false } = {}) {
    const world = await setup();
    if (!empty) await world.runner(world.a).syncNow();
    const calls: string[] = [];
    const shown: { epoch: number; restart?: boolean }[] = [];
    let answer: () => { confirmed: boolean; allUpdated: boolean } = () => ({
      confirmed: true,
      allUpdated: true,
    });
    const client: RelayClient = {
      devicesKey: async ({ body }) => {
        calls.push("key");
        shown.push(body);
        return answer();
      },
      syncPull: (args) => {
        calls.push("pull");
        return world.relay.syncPull(args);
      },
      syncPush: (args) => {
        calls.push("push");
        return world.relay.syncPush(args);
      },
    };
    const wrong = vi.fn();
    const runner = new SyncRunner(world.a, {
      client,
      keyEpoch: 1,
      wallMs: () => world.clock.now,
      today: () => "2026-12-13" as IsoDate,
      timers: world.clock,
      onWrongPocket: wrong,
    });
    return {
      ...world,
      calls,
      shown,
      client,
      wrong,
      r: runner,
      refuse: (error: Error) => {
        answer = () => {
          throw error;
        };
      },
    };
  }

  it("once per opened store, first; an empty one says it starts again", async () => {
    const { a, r, calls, shown } = await keyed({ empty: true });
    await r.syncNow();
    await a.run(expense(nextId(), 100));
    await r.syncNow();
    expect(calls).toEqual(["key", "pull", "push", "pull"]);
    expect(shown).toEqual([{ epoch: 1, proof: a.relayProof, restart: true }]);
  });

  it("an edit made before anything was pulled: it still starts again, and the edit goes up", async () => {
    const { a, r, shown, calls } = await keyed({ empty: true });
    await a.run({
      type: "account.create",
      body: {
        id: nextId(),
        name: "Livret",
        kind: "savings",
        startingBalance: 0,
        startingDate: "2026-12-01" as IsoDate,
      },
    });
    expect(a.outboxCount).toBeGreaterThan(0);
    await r.syncNow();
    expect(shown).toEqual([{ epoch: 1, proof: a.relayProof, restart: true }]);
    expect(calls).toContain("push");
    expect(a.outboxCount).toBe(0);
  });

  it("the Pocket's key not confirmed yet: syncing goes on", async () => {
    const { r, refuse, relay, a } = await keyed();
    refuse(new ApiError(409, "key_unconfirmed", ""));
    await a.run(expense(nextId(), 100));
    expect(await r.syncNow()).toMatchObject({ state: "idle", unsent: 0 });
    expect(relay.pushes).toHaveLength(1);
  });

  it("a key the relay refuses: nothing goes up, the edit stays, tried again in two minutes", async () => {
    const { r, refuse, relay, a, clock } = await keyed();
    refuse(new ApiError(403, "key_refused", ""));
    await a.run(expense(nextId(), 100));
    expect(await r.syncNow()).toMatchObject({
      state: "failed",
      error: "key_refused",
      unsent: a.outboxCount,
    });
    expect(a.outboxCount).toBeGreaterThan(0);
    expect(relay.pushes).toHaveLength(0);
    expect(clock.pending()).toEqual([BACKOFF_MS.at(-1)]);
  });

  it("no room left on the relay (too_large): the edit stays, no quick retries", async () => {
    const { r, relay, a, clock } = await keyed();
    await a.run(expense(nextId(), 100));
    relay.failPush = Array.from(
      { length: 30 },
      () => new ApiError(413, "too_large", ""),
    );
    expect((await r.syncNow()).state).toBe("failed");
    expect(a.outboxCount).toBeGreaterThan(0);
    expect(clock.pending()).toEqual([BACKOFF_MS.at(-1)]);
  });

  it("another Pocket's session: it stops for good, the edit still here", async () => {
    const { r, refuse, a, clock, calls, wrong } = await keyed();
    refuse(new ApiError(409, "wrong_pocket", ""));
    await a.run(expense(nextId(), 100));
    await r.syncNow();
    expect(wrong).toHaveBeenCalledOnce();
    expect(a.outboxCount).toBeGreaterThan(0);
    expect(clock.pending()).toEqual([]);
    const before = calls.length;
    await r.syncNow();
    expect(calls).toHaveLength(before);
  });
});
