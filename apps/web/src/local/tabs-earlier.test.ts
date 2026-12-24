// A tab opened before this version stays open beside the new ones for a while
// after a deploy. Its messages have another shape: its keys carry no proof,
// and each question has a message of its own. The earlier tab here is a bare
// channel that speaks those messages, both as the leader and as a follower.
import {
  base64urlToBytes,
  bytesToBase64url,
  type CommandInput,
  deriveKeys,
  hexToBytes,
  type Id,
  type IsoDate,
  LocalStore,
  type PocketKeys,
  RECORD_KINDS,
  type StoreSeed,
  webCryptoProvider,
} from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IndexedDbAdapter } from "./adapter";
import { KeyStore } from "./key";
import { sealedWorld } from "./seed";
import {
  LeaderSilentError,
  NoLeaderError,
  TabStore,
  type TabStoreOptions,
} from "./tabs";
import { FakeRelay } from "./testing";
import { unsentInBrowser } from "./wipe";

const provider = webCryptoProvider(globalThis.crypto);
const DATA_KEY = hexToBytes(CRYPTO_VECTORS.dataKey);
const KEY = { dataKey: DATA_KEY, epoch: 1 };
const NEXT = { dataKey: new Uint8Array(32).fill(9), epoch: 2 };
const TODAY = "2026-12-10" as IsoDate;
const DEVICE = "0193a5b2-7c00-7000-8000-0000000000d1" as Id;
const EDIT = "0193a5b2-7c00-7000-8000-00000000f201" as Id;

type Told = { t: string; [field: string]: unknown };

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  vi.useRealTimers();
  for (const clean of cleanups.splice(0).reverse()) await clean();
});

async function until(check: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 3_000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

const expense = (id: Id, amount: number) =>
  ({
    type: "transaction.upsert",
    id,
    body: {
      type: "expense",
      amount,
      date: "2026-12-09" as IsoDate,
      accountId: X.accounts.compteCourant,
      lineId: X.lines.courses,
      tags: [],
    },
  }) satisfies CommandInput;

/** All the relay holds, as rows. */
const pulled = async () =>
  (await relay.syncPull()).records.map((r) => ({
    slot: base64urlToBytes(r.slot),
    epoch: r.epoch,
    hlc: r.hlc,
    blob: base64urlToBytes(r.blob),
  }));

/** The handles as the earlier version derived them. */
function withoutProof(keys: PocketKeys): PocketKeys {
  const { proof: _, ...earlier } = keys;
  return earlier as PocketKeys;
}

let pocketId: Id;
let idb: IDBFactory;
let relay: FakeRelay;
let keys: PocketKeys;
let tabs = 0;

beforeEach(async () => {
  pocketId = `0193a5b2-7c00-7000-8000-${bytesToBase64url(
    crypto.getRandomValues(new Uint8Array(9)),
  )
    .replace(/[^a-f0-9]/g, "0")
    .toLowerCase()
    .padEnd(12, "0")
    .slice(0, 12)}` as Id;
  idb = new IDBFactory();
  relay = new FakeRelay();
  keys = await deriveKeys(provider, DATA_KEY, 1);
  await relay.seed(await sealedWorld(provider, keys, pocketId));
});

function tab(extra: Partial<TabStoreOptions> = {}): TabStore {
  const t = TabStore.start({
    pocketId,
    deviceId: DEVICE,
    indexedDB: idb,
    keyRange: IDBKeyRange,
    keyStore: new KeyStore({ indexedDB: idb }),
    client: relay,
    pinnedToday: TODAY,
    triggers: () => () => {},
    tabId: `new-${++tabs}`,
    ...extra,
  });
  cleanups.push(() => t.close());
  return t;
}

/** A bare channel: what it hears, and what it says. */
function earlierTab(id: string) {
  const channel = new BroadcastChannel(`pocket-store-${pocketId}`);
  const heard: Told[] = [];
  let onMessage = (_: Told) => {};
  channel.onmessage = (e: MessageEvent<Told>) => {
    heard.push(e.data);
    onMessage(e.data);
  };
  cleanups.push(() => channel.close());
  return {
    id,
    heard,
    say: (msg: Told) => channel.postMessage(msg),
    answer: (on: (msg: Told) => void) => {
      onMessage = on;
    },
    /** The answer to the question `id`, once it came. */
    async told(id: number): Promise<Told> {
      const find = () => heard.find((m) => m.id === id && m.to !== undefined);
      await until(() => find() !== undefined, `answer ${id}`);
      return find() as Told;
    },
  };
}

/** The earlier version leading: it holds the lock and the open store, with `EDIT` unsent. */
async function earlierLeader() {
  const side = earlierTab("earlier");
  let release = () => {};
  await new Promise<void>((held) => {
    void navigator.locks.request(
      `pocket-store-${pocketId}`,
      () =>
        new Promise<void>((done) => {
          release = done;
          held();
        }),
    );
  });
  const adapter = new IndexedDbAdapter(pocketId, {
    indexedDB: idb,
    keyRange: IDBKeyRange,
  });
  const store = await LocalStore.open(adapter, provider, keys, {
    pocketId,
    deviceId: DEVICE,
    wallMs: () => Date.now(),
    today: () => TODAY,
    newId: () => crypto.randomUUID() as Id,
  });
  await store.applyPulled(await pulled(), relay.seq, { complete: true });
  await store.run(expense(EDIT, 4200));
  const records = () => RECORD_KINDS.flatMap((k) => store.state.records(k));
  const state = (to: string) =>
    side.say({
      t: "state",
      from: side.id,
      to,
      records: records(),
      keys: withoutProof(keys),
      sync: { state: "idle", unsent: store.outboxCount, lastPulledAt: TODAY },
      clockOffsetMs: 0,
    });
  side.answer((msg) => {
    if (msg.t === "hello") state(msg.from as string);
    if (msg.t === "run" && msg.to === side.id)
      void store.run(msg.command as CommandInput).then((outcome) => {
        side.say({ t: "outcome", to: msg.from, id: msg.id, outcome });
        side.say({
          t: "changed",
          from: side.id,
          records: records(),
          notes: [],
        });
      });
  });
  const leave = async () => {
    await store.settled();
    store.close();
    adapter.close();
    side.say({ t: "leaving", from: side.id });
    release();
  };
  cleanups.push(() => release());
  return { ...side, store, leave };
}

const ready = (t: TabStore) => t.snapshot.phase === "ready";
const amountOf = (t: TabStore, id: Id = EDIT) =>
  t.snapshot.state?.get("transaction", id)?.amount;

describe("beside a leader opened before this version", () => {
  it("follows it and writes through it; once it goes, opens the store with this browser's own key, the unsent edit kept", async () => {
    await new KeyStore({ indexedDB: idb }).keep(pocketId, KEY, {
      remember: true,
    });
    const earlier = await earlierLeader();
    const b = tab();
    await until(() => ready(b), "b follows");
    expect(amountOf(b)).toBe(4200);
    expect(await b.heldKey()).toMatchObject({ epoch: 1, proof: keys.proof });
    const mine = "0193a5b2-7c00-7000-8000-00000000f202" as Id;
    await b.run(expense(mine, 900));
    await until(() => amountOf(b, mine) === 900, "written");

    const phases: string[] = [];
    b.subscribe(() => phases.push(b.snapshot.phase));
    await earlier.leave();
    await until(
      () => b.snapshot.role === "leader" && ready(b),
      "b leads its store",
    );
    expect(phases).not.toContain("failed");
    expect([amountOf(b), amountOf(b, mine)]).toEqual([4200, 900]);
  });

  it("with the key kept for the tabs only, asks for it once the leader goes; the unsent edit waits here", async () => {
    const earlier = await earlierLeader();
    const b = tab();
    await until(() => ready(b), "b follows");
    expect(await b.heldKey()).toBeNull();
    const phases: string[] = [];
    b.subscribe(() => phases.push(b.snapshot.phase));
    await earlier.leave();
    await until(() => b.snapshot.phase === "locked", "locked");
    expect(phases).not.toContain("failed");
    expect(await unsentInBrowser(pocketId, idb)).toBe(1);
    await b.unlock(KEY, { remember: false });
    await until(() => ready(b), "opened");
    expect(amountOf(b)).toBe(4200);
  });

  it("each question it can't answer is refused at once, and nothing changes", async () => {
    await earlierLeader();
    const b = tab();
    await until(() => ready(b), "b follows");
    const seed = {} as StoreSeed;
    for (const asked of [
      () => b.carried(),
      () => b.quarantined(),
      () => b.confirmDate(),
      () => b.keepOwnUnsent({ pulledSeq: 0 }),
      () => b.pushNow(),
      () => b.unsentRecords(),
      () => b.switchKey(NEXT, seed, { remember: true }),
    ])
      await expect(asked()).rejects.toBeInstanceOf(LeaderSilentError);
    expect(ready(b)).toBe(true);
    expect(await unsentInBrowser(pocketId, idb)).toBe(1);
  });

  it("a leader that answers nothing is given a minute for a question, a command and a switch", async () => {
    const silent = earlierTab("silent");
    await new Promise<void>((held) => {
      void navigator.locks.request(`pocket-store-${pocketId}`, () => {
        held();
        return new Promise<void>((done) => cleanups.push(done));
      });
    });
    const b = tab();
    await until(() => silent.heard.some((m) => m.t === "hello"), "hello");
    silent.say({
      t: "state",
      from: silent.id,
      to: b.tabId,
      records: [],
      keys,
      sync: { state: "idle", unsent: 0, lastPulledAt: TODAY },
      clockOffsetMs: 0,
    });
    await until(() => ready(b), "b follows");
    const seed = {} as StoreSeed;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const errors: Record<string, unknown> = {};
    const note = (name: string, work: Promise<unknown>) =>
      work.catch((error: unknown) => {
        errors[name] = (error as Error).name;
      });
    const all = Promise.all([
      note("quarantined", b.quarantined()),
      note("keep", b.keepOwnUnsent({ pulledSeq: 0 })),
      note("push", b.pushNow()),
      note("unsent", b.unsentRecords()),
      note("carried", b.carried()),
      note("run", b.run(expense(EDIT, 1))),
      note("switch", b.switchKey(NEXT, seed, { remember: false })),
    ]);
    for (let i = 0; i < 40 && Object.keys(errors).length < 7; i++) {
      await vi.advanceTimersByTimeAsync(5_000);
      await new Promise((r) => setImmediate(r));
    }
    await all;
    expect(errors).toEqual({
      quarantined: "LeaderSilentError",
      keep: "LeaderSilentError",
      push: "LeaderSilentError",
      unsent: "LeaderSilentError",
      carried: "LeaderSilentError",
      // It may have run: never sent again blindly.
      run: "LeaderLostError",
      switch: "LeaderSilentError",
    });
  });
});

describe("leading, beside a follower opened before this version", () => {
  async function leading() {
    await new KeyStore({ indexedDB: idb }).keep(pocketId, KEY, {
      remember: true,
    });
    const a = tab();
    await until(() => ready(a) && amountOf(a) === undefined, "a opened");
    await until(() => a.snapshot.sync?.state === "idle", "synced");
    const earlier = earlierTab("earlier");
    return { a, earlier };
  }
  const offline = () => new Error("offline");

  it("answers its hello, its commands and its questions in its own words", async () => {
    const { a, earlier } = await leading();
    const ask = { from: earlier.id, to: a.tabId };
    earlier.say({ t: "hello", from: earlier.id });
    await until(() => earlier.heard.some((m) => m.t === "state"), "state");
    relay.failPush = Array.from({ length: 50 }, offline);
    earlier.say({ t: "run", ...ask, id: 1, command: expense(EDIT, 4200) });
    expect(await earlier.told(1)).toMatchObject({
      t: "outcome",
      to: "earlier",
    });
    expect(amountOf(a)).toBe(4200);

    earlier.say({ t: "push", ...ask, id: 2 });
    expect(await earlier.told(2)).toEqual({
      t: "kept",
      to: "earlier",
      id: 2,
      size: 1,
    });
    earlier.say({ t: "unsent", ...ask, id: 3 });
    const list = await earlier.told(3);
    expect(list.t).toBe("unsentList");
    expect((list.records as { id: string }[]).map((r) => r.id)).toEqual([EDIT]);
    earlier.say({ t: "keep", ...ask, id: 4, pulledSeq: relay.seq });
    expect(await earlier.told(4)).toMatchObject({ t: "kept", size: 1 });
    // Its switch would start an empty store: refused, everything still here.
    earlier.say({
      t: "switch",
      ...ask,
      id: 5,
      keys: withoutProof(await deriveKeys(provider, NEXT.dataKey, 2)),
      expected: "",
    });
    const switched = await earlier.told(5);
    expect(switched).toMatchObject({ t: "switched", to: "earlier" });
    expect(switched.failed).toEqual(expect.any(String));
    earlier.say({ t: "syncNow" });
    earlier.say({ t: "leaving", from: earlier.id });
    await new Promise((r) => setTimeout(r, 20));
    expect(ready(a)).toBe(true);
    expect(amountOf(a)).toBe(4200);
    expect(await unsentInBrowser(pocketId, idb)).toBe(1);
  });

  it("its unlock opens the store with the key it kept on this browser", async () => {
    const a = tab();
    await until(() => a.snapshot.phase === "locked", "locked");
    const earlier = earlierTab("earlier");
    await new KeyStore({ indexedDB: idb }).keep(pocketId, KEY, {
      remember: true,
    });
    earlier.say({ t: "unlock", keys: withoutProof(keys) });
    await until(() => ready(a), "opened");
  });

  it("its unlock with a key kept for its tab only leaves this one locked, never failed", async () => {
    const a = tab();
    await until(() => a.snapshot.phase === "locked", "locked");
    const phases: string[] = [];
    a.subscribe(() => phases.push(a.snapshot.phase));
    const earlier = earlierTab("earlier");
    earlier.say({ t: "unlock", keys: withoutProof(keys) });
    await until(() => phases.includes("locked"), "still locked");
    expect(phases).not.toContain("failed");
    await expect(a.run(expense(EDIT, 1))).rejects.toBeInstanceOf(NoLeaderError);
  });
});

describe("a store left under another key", () => {
  /** A store at epoch 1 with `EDIT` unsent, its key gone from this browser. */
  async function leftBehind({ unsent = true, marked = true } = {}) {
    const a = tab({ devKey: bytesToBase64url(DATA_KEY) });
    await until(() => ready(a), "opened");
    await until(() => a.snapshot.sync?.state === "idle", "synced");
    if (unsent) {
      relay.failPush = Array.from({ length: 50 }, () => new Error("offline"));
      await a.run(expense(EDIT, 4200));
    }
    await a.close();
    relay.failPush = [];
    if (!marked) {
      const db = await new Promise<IDBDatabase>((done) => {
        const open = idb.open(`pocket-store-${pocketId}`);
        open.onsuccess = () => done(open.result);
      });
      const tx = db.transaction(["state"], "readwrite");
      tx.objectStore("state").delete("key");
      await new Promise((done) => {
        tx.oncomplete = done;
      });
      db.close();
    }
    // Another device changed the key meanwhile.
    relay.rows.clear();
    await relay.seed(
      await sealedWorld(
        provider,
        await deriveKeys(provider, NEXT.dataKey, 2),
        pocketId,
      ),
    );
  }

  it.each([true, false])(
    "the current key doesn't open it: it says how many edits it holds and changes nothing (marked: %s)",
    async (marked) => {
      await leftBehind({ marked });
      const b = tab();
      await until(() => b.snapshot.phase === "locked", "locked");
      const phases: string[] = [];
      b.subscribe(() => phases.push(b.snapshot.phase));
      await expect(b.unlock(NEXT, { remember: true })).rejects.toMatchObject({
        name: "OtherStoreKeyError",
        unsent: 1,
      });
      expect(phases).not.toContain("ready");
      expect(await unsentInBrowser(pocketId, idb)).toBe(1);
      expect(
        await new KeyStore({ indexedDB: idb }).recall(pocketId),
      ).toBeNull();
      // Its own key still opens it, with the edit.
      await b.unlock(KEY, { remember: true });
      await until(() => ready(b), "opened");
      expect(amountOf(b)).toBe(4200);
    },
  );

  it("starts again under the current key once asked to, from a follower too, and pulls", async () => {
    await leftBehind();
    const b = tab();
    await until(() => b.snapshot.phase === "locked", "locked");
    const c = tab();
    await until(() => c.snapshot.phase === "locked", "c locked");
    await c.unlock(NEXT, { remember: true, startAgain: true });
    await until(() => ready(b) && ready(c), "opened");
    await until(
      () => (c.snapshot.state?.all("transaction").length ?? 0) > 0,
      "pulled",
    );
    expect(b.snapshot.sync?.quarantine).toBe(0);
    expect(amountOf(b)).toBeUndefined();
  });

  it("the key kept here isn't the store's: it stays locked, both as they were", async () => {
    await leftBehind();
    await new KeyStore({ indexedDB: idb }).keep(pocketId, NEXT, {
      remember: true,
    });
    const b = tab();
    await until(() => b.snapshot.phase === "locked", "locked");
    expect((await b.dataKey())?.epoch).toBe(2);
    expect(await unsentInBrowser(pocketId, idb)).toBe(1);
  });

  it("a store the earlier version opened and wrote under this very key opens", async () => {
    await leftBehind({ unsent: false, marked: false });
    const next = await deriveKeys(provider, NEXT.dataKey, 2);
    const adapter = new IndexedDbAdapter(pocketId, {
      indexedDB: idb,
      keyRange: IDBKeyRange,
    });
    const store = await LocalStore.open(adapter, provider, next, {
      pocketId,
      deviceId: DEVICE,
      wallMs: () => Date.now(),
      today: () => TODAY,
      newId: () => crypto.randomUUID() as Id,
    });
    await store.applyPulled(await pulled(), relay.seq, { complete: true });
    await store.run(expense(EDIT, 700));
    await store.settled();
    store.close();
    adapter.close();
    await new KeyStore({ indexedDB: idb }).keep(pocketId, NEXT, {
      remember: true,
    });
    const b = tab();
    await until(() => ready(b), "opened");
    expect(amountOf(b)).toBe(700);
  });

  it("the key of a change of key kept here still opens it", async () => {
    const { rotationKeyId } = await import("@/keys/rotation-key");
    await leftBehind();
    const kept = new KeyStore({ indexedDB: idb });
    await kept.keep(rotationKeyId(pocketId), KEY, {
      remember: true,
      of: pocketId,
    });
    await kept.keep(pocketId, NEXT, { remember: true });
    const b = tab();
    await until(() => ready(b), "opened");
    expect(amountOf(b)).toBe(4200);
    // The Pocket's key stays the one kept.
    expect((await kept.recall(pocketId))?.epoch).toBe(2);
  });
});
