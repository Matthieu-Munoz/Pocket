// The web's sync runner (design §7.2): push the outbox, then pull every page,
// with the phone's backoff; clock_skew corrects the offset and retries once.
import {
  ApiError,
  base64urlToBytes,
  bytesToBase64url,
  CRYPTO_VECTORS,
  deriveKeys,
  hexToBytes,
  type Id,
  type IsoDate,
  LocalStore,
  type SealedRecordWire,
  type SyncPullResponse,
  type SyncPushResponse,
  webCryptoProvider,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { IndexedDbAdapter } from "./adapter";
import { sealedWorld } from "./seed";
import { BACKOFF_MS, type RelayClient, SyncRunner } from "./sync";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = CRYPTO_VECTORS.pocketId as Id;
const NOW = Date.parse("2026-12-13T10:00:00.000Z");

/** The relay's rule: the newest clock per slot, a seq for each version kept. */
class FakeRelay implements RelayClient {
  seq = 0;
  rows = new Map<string, { record: SealedRecordWire; seq: number }>();
  pushes: SealedRecordWire[][] = [];
  pageSize = 1000;
  /** Errors to throw before the next calls, in order (null: answer). */
  failPush: (Error | null)[] = [];
  failPull: (Error | null)[] = [];
  /** Lose the answer after the push landed (the tab killed mid-push). */
  dropPushAnswer = 0;

  async syncPush({
    body,
  }: {
    body: { records: SealedRecordWire[] };
  }): Promise<SyncPushResponse> {
    const fail = this.failPush.shift();
    if (fail) throw fail;
    this.pushes.push(body.records);
    const superseded: SyncPushResponse["superseded"] = [];
    for (const record of body.records) {
      const held = this.rows.get(record.slot);
      if (held && held.record.hlc > record.hlc) {
        superseded.push({ slot: record.slot, hlc: held.record.hlc });
      } else if (!held || held.record.hlc < record.hlc) {
        this.rows.set(record.slot, { record, seq: ++this.seq });
      }
    }
    if (this.dropPushAnswer > 0) {
      this.dropPushAnswer--;
      throw new ApiError(0, "network", "Serveur injoignable");
    }
    return { seq: this.seq, superseded };
  }

  async syncPull({
    query,
  }: {
    query?: { after: number | string };
  }): Promise<SyncPullResponse> {
    const fail = this.failPull.shift();
    if (fail) throw fail;
    const after = Number(query?.after ?? 0);
    const newer = [...this.rows.values()]
      .filter((r) => r.seq > after)
      .sort((a, b) => a.seq - b.seq);
    const page = newer.slice(0, this.pageSize);
    const more = newer.length > page.length;
    const last = page.at(-1);
    return {
      records: page.map((r) => r.record),
      seq: more && last ? last.seq : this.seq,
      more,
    };
  }

  async seed(rows: Awaited<ReturnType<typeof sealedWorld>>) {
    for (const row of rows) {
      const record = {
        slot: bytesToBase64url(row.slot),
        epoch: row.epoch,
        hlc: row.hlc,
        blob: bytesToBase64url(row.blob),
      };
      this.rows.set(record.slot, { record, seq: ++this.seq });
    }
  }
}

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
  const keys = await deriveKeys(provider, hexToBytes(CRYPTO_VECTORS.dataKey), 1);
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

const expense = (id: Id, amount: number) =>
  ({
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
  }) as const;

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

  it("clock_skew: corrects the offset from the server's time and retries once", async () => {
    const { clock, relay, a, runner } = await setup();
    const ra = runner(a);
    await ra.syncNow();
    await a.run(expense(nextId(), 100));
    const serverTime = new Date(clock.now - 60 * 60_000).toISOString();
    relay.failPush = [
      new ApiError(409, "clock_skew", "", { serverTime }),
    ];
    const status = await ra.syncNow();
    expect(status.state).toBe("idle");
    expect(a.meta.clockOffsetMs).toBe(-60 * 60_000);
    expect(a.pending(100)).toEqual([]);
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
    relay.failPush = [new ApiError(409, "sync_off", "Synchronisation désactivée")];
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
});
