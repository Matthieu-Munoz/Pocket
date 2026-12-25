// One leader tab per origin (Web Locks) runs the store, its sync and every
// write; the other tabs send commands over BroadcastChannel and receive the
// state's changes; the leader closing hands over (plan, Task WS1).
import {
  ApiError,
  bytesToBase64url,
  CAUGHT_UP_MS,
  CONFLICT_MESSAGES,
  type CommandInput,
  deriveKeys,
  hexToBytes,
  type Id,
  type IsoDate,
  type MonthKey,
  type StoreSeed,
  sealSeed,
  webCryptoProvider,
} from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { undoMonthClose } from "@/ui/close/close-screen";
import { closeGate, resultOf } from "@/ui/close/local-run";
import { storedKeyMark } from "./adapter";
import { BrowserSession } from "./browser-session";
import { KeyStore } from "./key";
import { sealedWorld } from "./seed";
import {
  LeaderLostError,
  NotPulledError,
  TabStore,
  type TabStoreOptions,
} from "./tabs";
import { FakeRelay } from "./testing";

const provider = webCryptoProvider(globalThis.crypto);
const DEV_KEY = bytesToBase64url(hexToBytes(CRYPTO_VECTORS.dataKey));
const TODAY = "2026-12-10" as IsoDate;

const randomPocket = () =>
  `0193a5b2-7c00-7000-8000-${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("")}` as Id;

const open: TabStore[] = [];
afterEach(async () => {
  for (const t of open.splice(0)) await t.close();
});

/** Waits until `check` holds (messages between tabs are asynchronous). */
async function until(check: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 3_000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

async function browser() {
  const pocketId = randomPocket();
  const relay = new FakeRelay();
  const keys = await deriveKeys(
    provider,
    hexToBytes(CRYPTO_VECTORS.dataKey),
    1,
  );
  await relay.seed(await sealedWorld(provider, keys, pocketId));
  const idb = new IDBFactory();
  let tabs = 0;
  const tab = (extra: Partial<TabStoreOptions> = {}) => {
    const deviceId = "0193a5b2-7c00-7000-8000-0000000000d1" as Id;
    const t = TabStore.start({
      pocketId,
      deviceId,
      devKey: DEV_KEY,
      indexedDB: idb,
      keyRange: IDBKeyRange,
      keyStore: new KeyStore({ indexedDB: idb }),
      client: relay,
      pinnedToday: TODAY,
      triggers: () => () => {},
      tabId: `tab-${++tabs}`,
      ...extra,
    });
    open.push(t);
    return t;
  };
  return { pocketId, relay, idb, tab };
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
    date: "2026-12-09" as IsoDate,
    accountId: X.accounts.compteCourant,
    lineId: X.lines.courses,
    tags: [],
  },
});

/**
 * A tab's channel the test can cut, as when the browser closes the tab: no
 * React cleanup, no `close()`, no `leaving`. `onRun` sees each `run` the tab
 * receives, right after the tab handled it.
 */
function cuttable(onRun?: () => void) {
  let cut = false;
  const factory = (name: string) => {
    const real = new BroadcastChannel(name);
    return {
      set onmessage(handle: (e: MessageEvent) => void) {
        real.onmessage = (e: MessageEvent) => {
          if (cut) return;
          handle(e);
          if ((e.data as { t: string }).t === "run") onRun?.();
        };
      },
      postMessage(msg: unknown) {
        if (!cut) real.postMessage(msg);
      },
      close() {
        real.close();
      },
    } as unknown as BroadcastChannel;
  };
  return {
    factory,
    cut() {
      cut = true;
    },
  };
}

/**
 * BroadcastChannel in memory, for three tabs and more: Node's own can clone
 * a CryptoKey to one receiver but not to several ("Message could not be
 * posted"), which a browser does. Each receiver gets its own clone, later.
 * `sent` keeps every message posted, `received` every clone delivered.
 */
function memoryBus() {
  const ports = new Map<
    string,
    Set<{ onmessage: ((e: MessageEvent) => void) | null }>
  >();
  const sent: unknown[] = [];
  const received: unknown[] = [];
  const factory = (name: string) => {
    const peers = ports.get(name) ?? new Set();
    ports.set(name, peers);
    const port = {
      onmessage: null as ((e: MessageEvent) => void) | null,
      postMessage(msg: unknown) {
        sent.push(msg);
        for (const peer of peers) {
          if (peer === port) continue;
          const data: unknown = structuredClone(msg);
          received.push(data);
          setTimeout(() => peer.onmessage?.({ data } as MessageEvent), 0);
        }
      },
      close() {
        peers.delete(port);
      },
    };
    peers.add(port);
    return port as unknown as BroadcastChannel;
  };
  return Object.assign(factory, { sent, received });
}

/** Every CryptoKey and every byte array in a message, however deep. */
function keyMaterial(value: unknown) {
  const found = { keys: [] as CryptoKey[], bytes: 0 };
  const walk = (v: unknown): void => {
    if (v instanceof CryptoKey) found.keys.push(v);
    else if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) found.bytes++;
    else if (v !== null && typeof v === "object") {
      for (const inner of Object.values(v)) walk(inner);
    }
  };
  walk(value);
  return found;
}

/** The browser closing a tab: its messages stop and its Web Lock is released. */
function crash(t: TabStore, channel: { cut(): void }): void {
  channel.cut();
  (t as unknown as { releaseLock: () => void }).releaseLock();
}

/** Settles within 3 s, or says it hung. */
function settles<T>(p: Promise<T>): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("never settled")), 3_000),
    ),
  ]);
}

/**
 * The store's IndexedDB, which refuses to open while `broken` (a full disk,
 * a private window): the store fails, the key store (its own factory) not.
 */
function flakyStorage(idb: IDBFactory) {
  const storage = { broken: true, factory: undefined as unknown as IDBFactory };
  storage.factory = {
    open: (name: string, version?: number) => {
      if (storage.broken) throw new Error("storage refused");
      return idb.open(name, version);
    },
    deleteDatabase: (name: string) => idb.deleteDatabase(name),
    databases: () => idb.databases(),
    cmp: (a: unknown, b: unknown) => idb.cmp(a, b),
  } as IDBFactory;
  return storage;
}

/** Every phase a tab shows, in order. */
function phasesOf(t: TabStore): string[] {
  const seen: string[] = [t.snapshot.phase];
  t.subscribe(() => {
    if (seen.at(-1) !== t.snapshot.phase) seen.push(t.snapshot.phase);
  });
  return seen;
}

/** What a rotation hands the switch: all `t`'s store holds, under `key`, `unsent` (`kind:id`) still to send. */
async function seedOf(
  t: TabStore,
  pocketId: Id,
  key: { dataKey: Uint8Array; epoch: number },
  unsent: string[] = [],
): Promise<StoreSeed> {
  const keys = await deriveKeys(provider, key.dataKey, key.epoch);
  const carried = await settles(t.carried());
  return sealSeed(provider, keys, pocketId, carried, new Set(unsent));
}

const ready = (t: TabStore) => t.snapshot.phase === "ready";
const failed = (t: TabStore) => t.snapshot.phase === "failed";
const txCount = (t: TabStore) =>
  t.snapshot.state?.all("transaction").length ?? -1;

describe("month changes at the leader's turn", () => {
  const month = "2026-11" as MonthKey;
  const reopen = { type: "month.reopen", month } as const;
  const close = {
    type: "month.close",
    month,
    body: { leftoverChoice: { kind: "carry" } },
  } as const;
  const refused = { error: "conflict", message: "Disponible en ligne" };
  const readyToClose = (tab: TabStore) =>
    closeGate(tab.snapshot.sync, true, Date.now()) === "ready";

  it.each([close, reopen])(
    "$type from a ready follower waits for a new attempt after a lost push answer",
    async (command) => {
      const { tab, relay } = await browser();
      const leader = tab();
      await until(() => readyToClose(leader), "initial sync");
      if (command.type === "month.close") {
        expect(await leader.run(reopen)).toHaveProperty("result");
        await until(() => readyToClose(leader), "November reopened and sent");
      }

      // Hold only the outbound command. The leader can still publish changes.
      let deliver!: () => void;
      const follower = tab({
        channel: (name) => {
          const channel = new BroadcastChannel(name);
          const send = channel.postMessage.bind(channel);
          channel.postMessage = (msg) => {
            if (msg.t === "run") {
              deliver = () => send(msg);
              channel.postMessage = send;
            } else send(msg);
          };
          return channel;
        },
      });
      await until(() => readyToClose(follower), "follower gate open");
      expect(follower.snapshot.role).toBe("follower");
      const pending = follower.run(command);
      relay.dropPushAnswer = 1;
      const id = randomPocket();
      expect(await leader.run(expense(id, 1200))).toHaveProperty("result");
      await until(
        () => leader.snapshot.sync?.state === "offline",
        "lost reply",
      );
      const version = leader.snapshot.version;
      deliver();
      expect(await pending).toEqual(refused);
      expect(leader.snapshot.version).toBe(version);
      expect((await leader.unsentRecords()).map((r) => r.id)).toEqual([id]);
      leader.syncNow();
      await until(() => readyToClose(follower), "sent and pulled");
      expect(await follower.run(command)).toMatchObject({
        writes: expect.arrayContaining([
          expect.objectContaining({ kind: "monthClose" }),
        ]),
      });
    },
  );

  it("Undo in the follower waits for the leader's in-flight close push", async () => {
    const { tab, relay } = await browser();
    const leader = tab();
    await until(() => readyToClose(leader), "initial sync");
    expect(await leader.run(reopen)).toHaveProperty("result");
    await until(() => readyToClose(leader), "November reopened and sent");
    const follower = tab();
    await until(() => readyToClose(follower), "follower gate open");
    const push = relay.syncPush.bind(relay);
    const held = Promise.withResolvers<void>();
    relay.syncPush = async (args) => {
      await held.promise;
      return push(args);
    };
    expect(await follower.run(close)).toHaveProperty("result");
    await until(
      () => follower.snapshot.sync?.state === "syncing",
      "close sending",
    );
    expect(follower.snapshot.sync?.unsent).toBeGreaterThan(0);
    const show = vi.fn();
    const undo = vi.fn(async () => resultOf(await follower.run(reopen)));
    const pending = undoMonthClose(
      new AbortController().signal,
      {
        read: () => follower.snapshot.sync,
        syncNow: () => follower.syncNow(),
      },
      undo,
      show,
    );
    expect(undo).not.toHaveBeenCalled();
    held.resolve();
    await pending;
    expect(show).not.toHaveBeenCalled();
    expect(undo).toHaveBeenCalledOnce();
    expect(
      leader.snapshot.state?.all("monthClose").find((c) => c.month === month)
        ?.reopenedAt,
    ).toEqual(expect.any(String));
  });

  it("rechecks after a queued edit even if the last sync was fresh", async () => {
    const { tab } = await browser();
    let hold = false;
    const leader = tab({ holdPush: () => hold });
    await until(() => readyToClose(leader), "initial sync");
    hold = true;
    const edit = leader.run(expense(randomPocket(), 1200));
    expect(readyToClose(leader)).toBe(true);
    const pending = leader.run(reopen);
    expect(await edit).toHaveProperty("result");
    expect(await pending).toEqual(refused);
    await leader.pushNow();
    expect(leader.snapshot.sync).toMatchObject({ state: "idle", unsent: 1 });
    expect(await leader.run(reopen)).toEqual(refused);
  });

  it("checks expiry at execution and accepts the exact boundary", async () => {
    const { tab } = await browser();
    let now = Date.now();
    const leader = tab({ wallMs: () => now });
    await until(() => readyToClose(leader), "initial sync");
    const pending = leader.run(reopen);
    now += CAUGHT_UP_MS + 1;
    expect(await pending).toEqual(refused);
    now -= 1;
    expect(await leader.run(reopen)).toHaveProperty("result");
  });

  it("a complete pull without a complete sync cannot authorize a month change", async () => {
    const { tab } = await browser();
    const leader = tab({ holdPush: () => true });
    await until(
      () =>
        leader.snapshot.sync?.state === "idle" && leader.snapshot.sync.pulled,
      "pulled",
    );
    expect(leader.snapshot.sync).toMatchObject({
      unsent: 0,
      lastSyncedAt: null,
    });
    expect(await leader.run(reopen)).toEqual(refused);
  });

  it("offline with sync off, a pending edit does not prevent either operation", async () => {
    const { tab, relay } = await browser();
    const leader = tab();
    await until(() => readyToClose(leader), "initial sync");
    vi.stubGlobal("navigator", { onLine: false });
    try {
      expect(await leader.run(reopen)).toEqual(refused);
      relay.failPush = Array.from(
        { length: 4 },
        () => new ApiError(409, "sync_off", "off"),
      );
      await leader.run(expense(randomPocket(), 1200));
      await until(() => leader.snapshot.sync?.state === "off", "local only");
      expect(leader.snapshot.sync?.unsent).toBe(1);
      expect(await leader.run(reopen)).toHaveProperty("result");
      await until(() => leader.snapshot.sync?.state === "off", "still local");
      expect(await leader.run(close)).toHaveProperty("result");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("TabStore", () => {
  it("one leader: it opens the store and syncs; the other tab follows with the same state", async () => {
    const { tab } = await browser();
    const a = tab();
    await until(
      () => ready(a) && txCount(a) > 0 && a.snapshot.sync?.state === "idle",
      "a ready and synced",
    );
    expect(a.snapshot.role).toBe("leader");

    const b = tab();
    await until(() => ready(b), "b ready");
    expect(b.snapshot.role).toBe("follower");
    expect(b.snapshot.state?.all("transaction")).toEqual(
      a.snapshot.state?.all("transaction"),
    );
    expect(b.snapshot.state?.records("line")).toEqual(
      a.snapshot.state?.records("line"),
    );
    expect(b.snapshot.sync?.state).toBe("idle");
  });

  it("waits for the pending time correction before posting automatic bills on reload", async () => {
    const { tab, relay } = await browser();
    const first = tab();
    await until(
      () => txCount(first) > 0 && first.snapshot.sync?.state === "idle",
      "loaded",
    );
    const existing = new Set(
      first.snapshot.state?.all("transaction").map((t) => t.id),
    );
    await first.close();
    const pull = relay.syncPull.bind(relay);
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    let pulling = false;
    relay.syncPull = async (args) => {
      pulling = true;
      await pending;
      return pull(args);
    };
    const a = tab({
      pinnedToday: null,
      wallMs: () => Date.parse("2027-03-15T11:00:00Z"),
      lastServerDate: () => ({
        date: "Thu, 10 Dec 2026 18:00:00 GMT",
        receivedAtMs: 0,
      }),
      monoNow: () => 0,
    });
    try {
      await until(() => ready(a) && pulling, "sync pending");
      const log = a.run({ type: "automatic.materialize" });
      // A regular command still completes immediately while offline or waiting.
      await a.run({ type: "icons.move" });
      release();
      expect(await log).not.toHaveProperty("error");
      const future = a.snapshot.state
        ?.all("transaction")
        .filter((t) => !existing.has(t.id) && t.date > TODAY);
      expect(future?.map((t) => t.date)).toEqual([]);
      expect(a.snapshot.clockOffsetMs).toBeLessThan(0);
    } finally {
      release();
    }
  });

  it("a browser set to 2030: once the relay's Date is known, the store's today is the relay's and an expense dated 2030 is refused (R4, R5)", async () => {
    const { tab } = await browser();
    const at2030 = Date.parse("2030-06-15T10:00:00.000Z");
    const a = tab({
      pinnedToday: null,
      wallMs: () => at2030,
      lastServerDate: () => ({
        date: "Thu, 10 Dec 2026 18:00:00 GMT",
        receivedAtMs: 0,
      }),
      monoNow: () => 0,
    });
    await until(
      () => ready(a) && txCount(a) > 0 && a.snapshot.sync?.state === "idle",
      "a ready and synced",
    );
    const dated = expense("0193a5b2-7c00-7000-8000-00000000e030" as Id, 990);
    const outcome = await a.run({
      ...dated,
      body: { ...dated.body, date: "2030-06-15" as IsoDate },
    });
    expect("error" in outcome).toBe(true);
    expect(
      "result" in
        (await a.run(
          expense("0193a5b2-7c00-7000-8000-00000000e031" as Id, 990),
        )),
    ).toBe(true);
    // The screens date their defaults by the same corrected clock (R4, C-3):
    // the leader's snapshot carries the relay's offset, and a follower's too.
    const offset = a.snapshot.clockOffsetMs;
    expect(
      Math.abs(offset - (Date.parse("2026-12-10T18:00:00Z") - at2030)),
    ).toBeLessThan(1_000);
    const b = tab({ pinnedToday: null, wallMs: () => at2030 });
    await until(() => ready(b), "b ready");
    expect(b.snapshot.role).toBe("follower");
    expect(b.snapshot.clockOffsetMs).toBe(offset);
  });

  it("before its first complete pull, a tab refuses every write to the settings record (it would replace the Pocket's from defaults) and an account's month (its closes and rows may be missing)", async () => {
    const { tab, relay } = await browser();
    relay.pageSize = 5;
    relay.failPull = [null, new ApiError(0, "network", "Serveur injoignable")];
    const a = tab();
    await until(
      () => ready(a) && a.snapshot.sync?.state === "offline",
      "a ready, its first pull cut",
    );
    expect(a.snapshot.sync?.lastPulledAt).toBeNull();
    const b = tab();
    await until(() => ready(b), "b ready");
    const writes: CommandInput[] = [
      { type: "settings.patch", body: { reminders: { closeEnabled: false } } },
      { type: "setup.patch", body: { done: true } },
      { type: "settings.startDay", body: { startDay: 5 } },
      {
        type: "account.create",
        body: {
          name: "Livret",
          kind: "savings",
          startingBalance: 0,
          startingDate: "2026-12-01",
        },
      },
      {
        type: "account.monthStart",
        id: "0193a5b2-7c00-7000-8000-00000000e0aa",
        body: { startDay: 2 },
      },
      // Another account for a line: its open rows are placed again too.
      {
        type: "line.patch",
        id: "0193a5b2-7c00-7000-8000-00000000e0ab",
        body: { defaultAccountId: "0193a5b2-7c00-7000-8000-00000000e0aa" },
      },
      {
        type: "line.patch",
        id: "0193a5b2-7c00-7000-8000-00000000e0ab",
        body: { name: "Loyer", defaultAccountId: null },
      },
    ];
    for (const t of [a, b]) {
      for (const command of writes) {
        await expect(t.run(command as never)).rejects.toBeInstanceOf(
          NotPulledError,
        );
      }
    }
    expect(relay.pushes).toEqual([]);
    // Any other edit of a line goes to the store, which answers.
    for (const t of [a, b]) {
      await expect(
        t.run({
          type: "line.patch",
          id: "0193a5b2-7c00-7000-8000-00000000e0ab" as Id,
          body: { name: "Loyer" },
        }),
      ).resolves.toMatchObject({ error: "not_found" });
    }

    a.syncNow();
    await until(() => a.snapshot.sync?.lastPulledAt != null, "a pulled");
    await until(() => b.snapshot.sync?.lastPulledAt != null, "b told");
    const outcome = await b.run({
      type: "settings.patch",
      body: { reminders: { closeEnabled: false } },
    });
    expect("error" in outcome).toBe(false);
  });

  it("before its first complete pull, a line changes account only later; its editor's save with the same account goes through", async () => {
    const { tab, relay } = await browser();
    relay.pageSize = 60;
    relay.failPull = [null, new ApiError(0, "network", "Serveur injoignable")];
    const a = tab();
    await until(
      () => ready(a) && a.snapshot.sync?.state === "offline",
      "a ready, its first pull cut",
    );
    const b = tab();
    await until(() => ready(b), "b ready");
    const line = a.snapshot.state
      ?.all("line")
      .find((l) => l.defaultAccountId !== null);
    if (!line) throw new Error("no line in the first page");
    const save = (t: TabStore, defaultAccountId: Id | null) =>
      t.run({
        type: "line.patch",
        id: line.id,
        body: { name: "Autre nom", defaultAccountId },
      });
    for (const t of [a, b]) {
      await expect(save(t, null)).rejects.toBeInstanceOf(NotPulledError);
      await expect(save(t, line.defaultAccountId)).resolves.toHaveProperty(
        "writes",
      );
    }

    a.syncNow();
    await until(() => a.snapshot.sync?.lastPulledAt != null, "a pulled");
    expect("error" in (await save(a, null))).toBe(false);
  });

  it("a follower's command runs in the leader, which pushes it; both tabs see it", async () => {
    const { tab, relay } = await browser();
    const a = tab();
    await until(() => ready(a) && txCount(a) > 0, "a synced");
    const b = tab();
    await until(() => ready(b), "b ready");
    const before = txCount(a);
    const pushes = relay.pushes.length;

    const id = "0193a5b2-7c00-7000-8000-00000000e001" as Id;
    const outcome = await b.run(expense(id, 4200));
    expect("error" in outcome).toBe(false);
    expect(a.snapshot.state?.get("transaction", id)?.amount).toBe(4200);
    await until(() => txCount(b) === before + 1, "b sees it");
    expect(b.snapshot.state?.get("transaction", id)?.amount).toBe(4200);
    await until(() => relay.pushes.length > pushes, "pushed");
  });

  it("every tab's sync status counts the changes not sent yet, kept by the leader (review nit: no second IndexedDB read)", async () => {
    const { tab, relay } = await browser();
    const a = tab();
    await until(() => ready(a) && txCount(a) > 0, "a synced");
    const b = tab();
    await until(() => ready(b), "b ready");
    expect(a.snapshot.sync?.unsent).toBe(0);
    expect(b.snapshot.sync?.unsent).toBe(0);

    relay.failPush = [new ApiError(0, "network", "down")];
    await b.run(expense("0193a5b2-7c00-7000-8000-00000000e00a" as Id, 1200));
    await until(() => b.snapshot.sync?.unsent === 1, "b counts it");
    expect(a.snapshot.sync?.unsent).toBe(1);

    a.syncNow();
    await until(
      () => a.snapshot.sync?.unsent === 0 && b.snapshot.sync?.unsent === 0,
      "sent",
    );
  });

  it("pushNow from a follower: the leader sends now and answers with what is left unsent (sign-out, design §8.5)", async () => {
    const { tab, relay } = await browser();
    const a = tab();
    await until(() => ready(a) && txCount(a) > 0, "a synced");
    const b = tab();
    await until(() => ready(b), "b ready");

    relay.failPush = [new ApiError(0, "network", "down")];
    await b.run(expense("0193a5b2-7c00-7000-8000-00000000e00c" as Id, 1400));
    await until(() => b.snapshot.sync?.unsent === 1, "b counts it");
    // The send that follows the write meets the failure, not pushNow's.
    await until(() => a.snapshot.sync?.state === "offline", "the send failed");
    const pushes = relay.pushes.length;
    expect(await b.pushNow()).toBe(0);
    expect(relay.pushes.length).toBeGreaterThan(pushes);

    // The relay refuses: what couldn't go is counted, never dropped.
    relay.failPush = Array.from(
      { length: 50 },
      () => new ApiError(409, "sync_off", "off"),
    );
    await b.run(expense("0193a5b2-7c00-7000-8000-00000000e00d" as Id, 1500));
    expect(await b.pushNow()).toBe(1);
    expect(await a.pushNow()).toBe(1);
  });

  it("keepOwnUnsent from a follower: the leader puts this browser's recent sent changes back as unsent, and every tab counts them", async () => {
    const { tab, relay } = await browser();
    const a = tab();
    await until(() => ready(a) && txCount(a) > 0, "a synced");
    const b = tab();
    await until(() => ready(b), "b ready");
    const pushes = relay.pushes.length;
    await b.run(expense("0193a5b2-7c00-7000-8000-00000000e00b" as Id, 1300));
    await until(
      () => relay.pushes.length > pushes && a.snapshot.sync?.unsent === 0,
      "sent",
    );
    // Sync off: the relay refuses every push from now on.
    relay.failPush = Array.from(
      { length: 50 },
      () => new ApiError(409, "sync_off", "off"),
    );

    const size = await b.keepOwnUnsent({ pulledSeq: 0 });
    expect(size).toBeGreaterThan(0);
    await until(
      () =>
        a.snapshot.sync?.unsent === size && b.snapshot.sync?.unsent === size,
      "both count them",
    );
    expect(await a.keepOwnUnsent({ pulledSeq: 0 })).toBe(size);
    // Their records, listed from the follower for their export.
    const listed = await b.unsentRecords();
    expect(listed).toHaveLength(size);
    expect(listed.map((r) => r.id)).toContain(
      "0193a5b2-7c00-7000-8000-00000000e00b",
    );
  });

  it("the leader's own write reaches the follower, and a refusal comes back as an outcome", async () => {
    const { tab } = await browser();
    const a = tab();
    await until(() => ready(a) && txCount(a) > 0, "a synced");
    const b = tab();
    await until(() => ready(b), "b ready");
    const id = "0193a5b2-7c00-7000-8000-00000000e002" as Id;
    const version = b.snapshot.version;
    await a.run(expense(id, 990));
    await until(
      () => b.snapshot.state?.get("transaction", id) != null,
      "b sees a's write",
    );
    expect(b.snapshot.version).toBeGreaterThan(version);

    const refused = await b.run({
      type: "transaction.delete",
      id: "0193a5b2-7c00-7000-8000-00000000ffff" as Id,
    });
    expect(refused).toMatchObject({ error: "not_found" });
  });

  it("the leader closing hands over to the follower, which keeps the state and syncs", async () => {
    const { tab, relay } = await browser();
    const a = tab();
    await until(() => ready(a) && txCount(a) > 0, "a synced");
    const b = tab();
    await until(() => ready(b), "b ready");
    const count = txCount(a);

    await a.close();
    await until(() => b.snapshot.role === "leader" && ready(b), "b leads");
    expect(txCount(b)).toBe(count);

    const pushes = relay.pushes.length;
    const id = "0193a5b2-7c00-7000-8000-00000000e003" as Id;
    expect("error" in (await b.run(expense(id, 100)))).toBe(false);
    await until(() => relay.pushes.length > pushes, "b pushes");

    // A third tab follows the new leader.
    const c = tab();
    await until(() => ready(c) && txCount(c) === count + 1, "c follows b");
  });

  it("without a key the tabs are locked; unlocking in a follower opens the leader's store", async () => {
    const { tab } = await browser();
    const a = tab({ devKey: null });
    await until(() => a.snapshot.phase === "locked", "a locked");
    expect(a.snapshot.role).toBe("leader");
    const b = tab({ devKey: null });
    await until(() => b.snapshot.phase === "locked", "b locked");

    await b.unlock(
      { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 },
      { remember: false },
    );
    await until(() => ready(a) && txCount(a) > 0, "a opened");
    await until(() => ready(b) && txCount(b) > 0, "b follows");
  });

  it("a remembered key opens the store after a reload, with no key given", async () => {
    const { tab } = await browser();
    const a = tab({ devKey: null });
    await until(() => a.snapshot.phase === "locked", "a locked");
    await a.unlock(
      { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 },
      { remember: true },
    );
    await until(() => ready(a) && txCount(a) > 0, "a opened");
    await a.close();

    const again = tab({ devKey: null });
    await until(() => ready(again) && txCount(again) > 0, "reopened");
  });

  it("not remembered: a reload with no other tab is locked again", async () => {
    const { tab } = await browser();
    const a = tab({ devKey: null });
    await until(() => a.snapshot.phase === "locked", "a locked");
    await a.unlock(
      { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 },
      { remember: false },
    );
    await until(() => ready(a), "a opened");
    await a.close();
    const again = tab({ devKey: null, keyStore: undefined });
    await until(() => again.snapshot.phase === "locked", "locked again");
  });

  it("a key switch in place: the store starts again under the new key and pulls, every tab follows, no reload (review nit: not remembered keeps working)", async () => {
    const { tab, relay, idb, pocketId } = await browser();
    const a = tab({ devKey: null });
    await until(() => a.snapshot.phase === "locked", "a locked");
    await a.unlock(
      { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 },
      { remember: false },
    );
    await until(() => ready(a) && txCount(a) > 0, "a opened");
    const b = tab({ devKey: null });
    await until(() => ready(b) && txCount(b) > 0, "b follows");
    const before = txCount(a);

    // The rotation re-sealed everything under epoch 2 and committed: the
    // relay holds only the new epoch's rows.
    const newKey = crypto.getRandomValues(new Uint8Array(32));
    const keys2 = await deriveKeys(provider, newKey, 2);
    relay.rows.clear();
    await relay.seed(await sealedWorld(provider, keys2, pocketId));

    // Run from the follower, as Appareils may be in any tab.
    const next = { dataKey: newKey, epoch: 2 };
    await settles(
      b.switchKey(next, await seedOf(b, pocketId, next), { remember: false }),
    );
    await until(() => ready(a) && txCount(a) === before, "a pulled again");
    await until(() => ready(b) && txCount(b) === before, "b follows");
    expect(a.snapshot.sync?.quarantine).toBe(0);
    // The switching tab holds the new key in memory, nothing on disk.
    const keyStore = (b as unknown as { keyStore: KeyStore }).keyStore;
    expect((await keyStore.recall(pocketId))?.epoch).toBe(2);
    expect(await new KeyStore({ indexedDB: idb }).recall(pocketId)).toBeNull();

    // The leader's tab reloaded: the other one leads with the new key.
    await a.close();
    await until(() => ready(b) && b.snapshot.role === "leader", "b leads");
    expect(txCount(b)).toBe(before);
    expect(b.snapshot.sync?.quarantine).toBe(0);
  });

  it("a key switch in the leader itself, remembered: kept on this browser for the next launch", async () => {
    const { tab, relay, idb, pocketId } = await browser();
    const a = tab();
    await until(() => ready(a) && txCount(a) > 0, "a opened");
    const before = txCount(a);
    const newKey = crypto.getRandomValues(new Uint8Array(32));
    relay.rows.clear();
    await relay.seed(
      await sealedWorld(
        provider,
        await deriveKeys(provider, newKey, 2),
        pocketId,
      ),
    );
    const next = { dataKey: newKey, epoch: 2 };
    await settles(
      a.switchKey(next, await seedOf(a, pocketId, next), { remember: true }),
    );
    await until(() => ready(a) && txCount(a) === before, "a pulled again");
    expect(
      (await new KeyStore({ indexedDB: idb }).recall(pocketId))?.epoch,
    ).toBe(2);
    await a.close();
    const again = tab({ devKey: null });
    await until(() => ready(again) && txCount(again) === before, "reopened");
  });

  it("the leader's tab closed by the browser: the follower's pending command settles once it leads", async () => {
    const { tab } = await browser();
    const channel = cuttable();
    const a = tab({ channel: channel.factory });
    await until(() => ready(a) && txCount(a) > 0, "a synced");
    const b = tab();
    await until(() => ready(b), "b ready");

    // A is gone before it reads the command: no answer, no `leaving`.
    channel.cut();
    const id = "0193a5b2-7c00-7000-8000-00000000e004" as Id;
    const pending = settles(b.run(expense(id, 700))).catch((e: unknown) => e);
    crash(a, channel);
    await until(() => b.snapshot.role === "leader" && ready(b), "b leads");
    // It may or may not have been applied: the follower is told so.
    expect(await pending).toBeInstanceOf(LeaderLostError);
    expect(b.snapshot.state?.get("transaction", id)).toBeNull();
  });

  it("the leader moves money and goes before it answers: the follower that takes over knows the move, and the same id moves nothing more (R2)", async () => {
    const { tab } = await browser();
    // A reads the command, then nothing it says gets out.
    const channel = cuttable(() => channel.cut());
    const a = tab({ channel: channel.factory });
    await until(() => ready(a) && txCount(a) > 0, "a synced");
    const b = tab();
    await until(() => ready(b), "b ready");
    const planned = (t: TabStore, lineId: Id) =>
      t.snapshot.state
        ?.all("lineOverride")
        .find((o) => o.lineId === lineId && o.month === "2026-12")?.amount;
    const move = {
      type: "plan.move",
      body: {
        id: "0193a5b2-7c00-7000-8000-00000000e006" as Id,
        month: "2026-12" as MonthKey,
        fromLineId: X.lines.coiffeur,
        toLineId: X.lines.sorties,
        amount: 1000,
      },
    } as const;

    const pending = settles(b.run(move)).catch((e: unknown) => e);
    await until(() => planned(a, X.lines.sorties) === 7000, "a moved");
    crash(a, channel);
    await until(() => b.snapshot.role === "leader" && ready(b), "b leads");
    // The follower can't tell whether it landed: it may send it again.
    expect(await pending).toBeInstanceOf(LeaderLostError);

    expect(await b.run(move)).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.moveDone,
    });
    expect(planned(b, X.lines.coiffeur)).toBe(1500);
    expect(planned(b, X.lines.sorties)).toBe(7000);
  });

  it("a leader handing over during a pull refuses an automatic command it has not started", async () => {
    const { tab, relay } = await browser();
    const first = tab();
    await until(
      () => txCount(first) > 0 && first.snapshot.sync?.state === "idle",
      "seeded",
    );
    const count = txCount(first);
    await first.close();
    let release!: () => void;
    let pulling = false;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const pull = relay.syncPull.bind(relay);
    relay.syncPull = async (args) => {
      pulling = true;
      await pending;
      return pull(args);
    };
    let closing: Promise<void> | undefined;
    const channel = cuttable(() => {
      closing = leader.close();
    });
    const leader = tab({
      channel: channel.factory,
      pinnedToday: null,
      wallMs: () => Date.parse("2027-03-15T11:00:00Z"),
      lastServerDate: () => ({
        date: "Thu, 10 Dec 2026 18:00:00 GMT",
        receivedAtMs: 0,
      }),
      monoNow: () => 0,
    });
    await until(() => ready(leader) && pulling, "returning");
    const follower = tab();
    await until(() => ready(follower), "follower");
    try {
      const answer = settles(
        follower.run({ type: "automatic.materialize" }),
      ).catch((e) => e.name);
      await until(() => !!closing, "closing");
      // The lock can move before the queued answer reaches the follower.
      // Neither delivery order permits a successful materialization.
      expect(["NoLeaderError", "LeaderLostError"]).toContain(await answer);
      release();
      await closing;
      await until(
        () => follower.snapshot.role === "leader" && ready(follower),
        "handover",
      );
      expect(txCount(follower)).toBe(count);
      await expect(
        follower.run({ type: "automatic.materialize" }),
      ).resolves.toMatchObject({ result: { logged: 0 } });
      expect(txCount(follower)).toBe(count);
    } finally {
      release();
    }
  });

  it("the leader closing mid-command still answers: the follower gets the outcome, not a refusal", async () => {
    const { tab } = await browser();
    let a: TabStore | null = null;
    let closing: Promise<void> | null = null;
    const channel = cuttable(() => {
      closing ??= a?.close() ?? null;
    });
    a = tab({ channel: channel.factory });
    await until(
      () => ready(a as TabStore) && txCount(a as TabStore) > 0,
      "a synced",
    );
    const b = tab();
    await until(() => ready(b), "b ready");

    const id = "0193a5b2-7c00-7000-8000-00000000e005" as Id;
    const outcome = await settles(b.run(expense(id, 1250)));
    expect("error" in outcome).toBe(false);
    await closing;
    await until(() => b.snapshot.role === "leader" && ready(b), "b leads");
    expect(b.snapshot.state?.get("transaction", id)?.amount).toBe(1250);
  });

  it("the leader's store failing to open: the follower is told, takes the lock, and opens it", async () => {
    const { tab } = await browser();
    const storage = flakyStorage(new IDBFactory());
    const a = tab({ indexedDB: storage.factory });
    await until(() => failed(a), "a failed");
    expect(a.snapshot.error).toMatch(/storage refused/);
    // Its lock is free: the next tab leads with storage that works.
    const b = tab();
    await until(() => ready(b) && txCount(b) > 0, "b opened");
    expect(b.snapshot.role).toBe("leader");
    await until(() => ready(a) && txCount(a) > 0, "a follows b");
    expect(a.snapshot.role).toBe("follower");
  });

  it("two tabs, the store failing for both: the follower shows failed, never waits forever; a retry opens it", async () => {
    const { tab, idb } = await browser();
    const storage = flakyStorage(idb);
    const a = tab({ indexedDB: storage.factory });
    await until(() => failed(a), "a failed");
    const b = tab({ indexedDB: storage.factory });
    const bPhases = phasesOf(b);
    await until(() => failed(b), "b failed");
    expect(bPhases).not.toContain("ready");

    storage.broken = false;
    b.retry();
    await until(() => ready(b) && txCount(b) > 0, "b opened on retry");
    expect(b.snapshot.role).toBe("leader");
    await until(() => ready(a) && txCount(a) > 0, "a follows b");
  });

  it("three tabs waiting when the leader fails: all show failed, then one retry brings every tab back", async () => {
    const { tab, idb } = await browser();
    const storage = flakyStorage(idb);
    const channel = memoryBus();
    const opts = { indexedDB: storage.factory, devKey: null, channel };
    // The leader has no key yet when the others join: they wait on it.
    const a = tab(opts);
    await until(() => a.snapshot.phase === "locked", "a locked");
    const b = tab(opts);
    const c = tab(opts);
    await until(
      () => b.snapshot.phase === "locked" && c.snapshot.phase === "locked",
      "b and c locked",
    );
    const bPhases = phasesOf(b);
    const cPhases = phasesOf(c);
    // Remembered: whichever tab takes the lock next finds the key.
    await a.unlock(
      { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 },
      { remember: true },
    );
    await until(() => failed(a) && failed(b) && failed(c), "every tab failed");
    expect(bPhases).toContain("failed");
    expect(cPhases).toContain("failed");
    // Nobody is left holding the lock, or waiting for it in `opening`.
    await new Promise((r) => setTimeout(r, 50));
    expect([a, b, c].map((t) => t.snapshot.phase)).toEqual([
      "failed",
      "failed",
      "failed",
    ]);

    storage.broken = false;
    b.retry();
    await until(
      () => [a, b, c].every((t) => ready(t) && txCount(t) > 0),
      "every tab ready",
    );
    expect([a, b, c].filter((t) => t.snapshot.role === "leader")).toEqual([b]);
  });

  it("keys cross the channel only as non-extractable CryptoKey handles, never as bytes", async () => {
    const { tab } = await browser();
    const channel = memoryBus();
    const a = tab({ devKey: null, channel });
    await until(() => a.snapshot.phase === "locked", "a locked");
    const b = tab({ devKey: null, channel });
    await until(() => b.snapshot.phase === "locked", "b locked");
    // b unlocks: the keys go to the leader (`unlock`), which opens and sends
    // them back with the records (`state`).
    await b.unlock(
      { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 },
      { remember: false },
    );
    await until(() => ready(a) && ready(b) && txCount(b) > 0, "b follows");

    const withKeys = (log: unknown[]) =>
      log.filter((m) => {
        const t = (m as { t: string }).t;
        return t === "unlock" || t === "state";
      }) as { t: string; keys: unknown }[];
    const sent = withKeys(channel.sent);
    expect(sent.map((m) => m.t)).toEqual(
      expect.arrayContaining(["unlock", "state"]),
    );
    for (const msg of [...sent, ...withKeys(channel.received)]) {
      const { keys, bytes } = keyMaterial(msg.keys);
      expect(keys.length).toBeGreaterThan(0);
      expect(bytes).toBe(0);
      for (const key of keys) {
        expect(key.extractable).toBe(false);
        await expect(crypto.subtle.exportKey("raw", key)).rejects.toThrow();
      }
      // Nothing else in the message carries bytes either.
      expect(keyMaterial(msg).bytes).toBe(0);
    }
  });
});

describe("a key switch keeps what the store holds", () => {
  const NEXT = {
    dataKey: new Uint8Array(32).fill(9),
    epoch: 2,
  };
  const offline = () => new ApiError(0, "network", "Serveur injoignable");

  it("a record the relay couldn't take under the new key is in the new store, in its outbox and in every tab's count", async () => {
    const { tab, relay, pocketId } = await browser();
    const a = tab();
    await until(() => ready(a) && txCount(a) > 0, "a opened");
    const b = tab();
    await until(() => ready(b) && txCount(b) > 0, "b follows");
    await until(() => a.snapshot.sync?.state === "idle", "synced");
    const [record] = a.snapshot.state?.all("transaction") ?? [];
    if (!record) throw new Error("no transaction");
    const key = `transaction:${record.id}`;
    const before = txCount(a);
    relay.failPush = Array.from({ length: 20 }, offline);

    const seed = await seedOf(b, pocketId, NEXT, [key]);
    expect(seed.outbox).toHaveLength(1);
    await settles(b.switchKey(NEXT, seed, { remember: true }));

    await until(() => a.snapshot.sync?.unsent === 1, "a counts it");
    await until(() => b.snapshot.sync?.unsent === 1, "b counts it");
    expect(txCount(a)).toBe(before);
    expect((await a.unsentRecords()).map((r) => r.id)).toEqual([record.id]);
    // It goes up under the new key once the relay takes it.
    relay.failPush = [];
    await settles(a.pushNow());
    expect(relay.pushes.at(-1)?.map((r) => r.epoch)).toEqual([2]);
    expect(a.snapshot.sync?.unsent).toBe(0);
  });

  it("offline, the switched store still shows everything the old one held", async () => {
    const { tab, relay, idb, pocketId } = await browser();
    const a = tab();
    await until(() => ready(a) && txCount(a) > 0, "a opened");
    const before = txCount(a);
    const seed = await seedOf(a, pocketId, NEXT);
    relay.failPull = Array.from({ length: 20 }, offline);
    await settles(a.switchKey(NEXT, seed, { remember: true }));
    expect(txCount(a)).toBe(before);
    await a.close();
    const again = tab({ devKey: null });
    await until(() => ready(again), "reopened");
    expect(txCount(again)).toBe(before);
    expect(await storedKeyMark(pocketId, idb)).toMatchObject({ epoch: 2 });
  });

  it("closed right after the store moved, the next open finds the key it is under", async () => {
    const { tab, relay, idb, pocketId } = await browser();
    const a = tab();
    await until(() => ready(a) && txCount(a) > 0, "a opened");
    const before = txCount(a);
    const held = await new KeyStore({ indexedDB: idb }).recall(pocketId);
    expect(held).toBeNull();
    const keys = new KeyStore({ indexedDB: idb });
    await keys.keep(
      pocketId,
      { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 },
      { remember: true },
    );
    relay.rows.clear();
    await relay.seed(
      await sealedWorld(
        provider,
        await deriveKeys(provider, NEXT.dataKey, 2),
        pocketId,
      ),
    );
    // The last step, the new key in the old one's place, never runs.
    const store = (a as unknown as { keyStore: KeyStore }).keyStore;
    vi.spyOn(store, "keep").mockRejectedValue(new Error("tab closed"));
    const seed = await seedOf(a, pocketId, NEXT);
    await expect(a.switchKey(NEXT, seed, { remember: true })).rejects.toThrow(
      "tab closed",
    );
    await a.close();
    expect((await keys.recall(pocketId))?.epoch).toBe(1);

    const again = tab({ devKey: null });
    await until(() => ready(again), "reopened");
    expect(txCount(again)).toBe(before);
    expect(again.snapshot.sync?.quarantine).toBe(0);
    expect(
      (await new KeyStore({ indexedDB: idb }).recall(pocketId))?.epoch,
    ).toBe(2);
  });

  it("closed before the store moved, the old key still opens it", async () => {
    const { tab, idb, pocketId } = await browser();
    const a = tab({ devKey: null });
    await until(() => a.snapshot.phase === "locked", "a locked");
    await a.unlock(
      { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 },
      { remember: true },
    );
    await until(() => ready(a) && txCount(a) > 0, "a opened");
    const before = txCount(a);
    await new KeyStore({ indexedDB: idb }).keepNext(pocketId, NEXT);
    await a.close();
    const again = tab({ devKey: null });
    await until(() => ready(again), "reopened");
    expect(txCount(again)).toBe(before);
    expect(again.snapshot.sync?.quarantine).toBe(0);
  });

  it("an edit made after the records were read keeps the old store open, with the edit", async () => {
    const { tab, pocketId } = await browser();
    const a = tab();
    await until(() => ready(a) && txCount(a) > 0, "a opened");
    const b = tab();
    await until(() => ready(b) && txCount(b) > 0, "b follows");
    const seed = await seedOf(b, pocketId, NEXT);
    const id = "0193a5b2-7c00-7000-8000-00000000f101" as Id;
    const switched = b.switchKey(NEXT, seed, { remember: true });
    await a.run(expense(id, 900));
    await expect(settles(switched)).rejects.toThrow("store changed");
    expect(a.snapshot.state?.get("transaction", id)?.amount).toBe(900);
    expect((await a.heldKey())?.epoch).toBe(1);
  });

  it("a key older than the store's is refused, the store and its key as they were", async () => {
    const { tab, idb, pocketId, relay } = await browser();
    const a = tab();
    await until(() => ready(a) && txCount(a) > 0, "a opened");
    await settles(
      a.switchKey(NEXT, await seedOf(a, pocketId, NEXT), { remember: false }),
    );
    await a.close();
    const again = tab({ devKey: null });
    await until(() => again.snapshot.phase === "locked", "locked");
    const pushes = relay.pushes.length;
    await expect(
      again.unlock(
        { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 },
        { remember: true },
      ),
    ).rejects.toThrow("older");
    expect(again.snapshot.phase).toBe("locked");
    expect(await new KeyStore({ indexedDB: idb }).recall(pocketId)).toBeNull();
    expect(relay.pushes).toHaveLength(pushes);
  });
});

describe("the end of a store under its screens", () => {
  /** Two pages of one browser: each with its own session. */
  async function twoTabs() {
    const world = await browser();
    const ends: string[] = [];
    const page = (name: string) => {
      const session = new BrowserSession();
      return world.tab({
        session,
        keyStore: new KeyStore({ indexedDB: world.idb, session }),
        onEnd: (why) => ends.push(`${name}:${why}`),
      });
    };
    const a = page("a");
    await until(() => ready(a) && txCount(a) > 0, "a opened");
    const b = page("b");
    await until(() => ready(b) && txCount(b) > 0, "b follows");
    return { ...world, a, b, ends };
  }

  it("signed out in one tab: the other shows no record, writes nothing and leaves the budget", async () => {
    const { a, b, ends, idb, pocketId } = await twoTabs();
    b.signOut();
    await until(() => ends.length > 0, "a ends");
    expect(ends).toEqual(["a:signedOut"]);
    expect(a.snapshot).toMatchObject({ phase: "opening", state: null });
    await expect(
      a.run(expense("0193a5b2-7c00-7000-8000-00000000f102" as Id, 100)),
    ).rejects.toThrow();
    await expect(
      a.unlock(
        { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 },
        { remember: true },
      ),
    ).rejects.toThrow();
    expect(await new KeyStore({ indexedDB: idb }).recall(pocketId)).toBeNull();
  });

  it("the session is another Pocket's: the store closes, its unsent changes still on this browser", async () => {
    const { a, relay, ends, tab } = await twoTabs();
    relay.failPush = Array.from(
      { length: 9 },
      () => new ApiError(409, "wrong_pocket", ""),
    );
    const id = "0193a5b2-7c00-7000-8000-00000000f103" as Id;
    const rows = relay.rows.size;
    await a.run(expense(id, 4200));
    await until(() => ends.includes("a:wrongPocket"), "a ends");
    expect(a.snapshot.state).toBeNull();
    expect(relay.rows.size).toBe(rows);
    for (const t of open.splice(0)) await t.close();
    relay.failPush = Array.from({ length: 9 }, offlineAnswer);
    const later = tab();
    await until(() => ready(later), "opened again");
    expect(later.snapshot.state?.get("transaction", id)?.amount).toBe(4200);
    expect(later.snapshot.sync?.unsent).toBeGreaterThan(0);
  });
});

const offlineAnswer = () => new ApiError(0, "network", "Serveur injoignable");
