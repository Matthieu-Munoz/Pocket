import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import {
  type CryptoProvider,
  type Id,
  type IsoDate,
  type LocalRecord,
  RECORD_KINDS,
  type RotationState,
  rotateKey,
} from "@pocket/shared";
import { afterEach, expect, it, vi } from "vitest";
import { launchAction } from "../../keys/launch";
import { createLocalController, type LocalController } from "./controller";
import type { DataKeyEntry } from "./key-store";
import { createSqliteAdapter, type StoreDb } from "./sqlite-adapter";
import { seedOf } from "./test-support";

// Exercise the real switch step, command queue and SQLite transactions, offline.
// SQLite blobs are integer labels pointing to synthetic records in this test.
vi.mock("../../../../../packages/shared/src/crypto/envelope", () => {
  const rows: LocalRecord[] = [];
  const labels = new Map<string, number>();
  return {
    deriveKeys: async (_: unknown, _label: unknown, epoch: number) => ({
      epoch,
    }),
    keyProofOf: async () => "next proof",
    slotOf: async (_: unknown, _k: unknown, kind: string, id: Id) => {
      const key = kind + id;
      if (!labels.has(key)) labels.set(key, labels.size + 1);
      return Uint8Array.of(labels.get(key) ?? 0);
    },
    sealRecord: async (
      _: unknown,
      _k: unknown,
      _c: unknown,
      row: LocalRecord,
    ) => Uint8Array.of(rows.push(row)),
    openRecord: async (
      _: unknown,
      _k: unknown,
      _c: unknown,
      label: Uint8Array,
    ) => rows[label[0] - 1],
  };
});

const previous: DataKeyEntry = {
  pocketId: "01939a00-0000-7000-8000-000000000001" as Id,
  deviceId: "01939a00-0000-7000-8000-000000000002" as Id,
  epoch: 1,
  dataKey: new Uint8Array(32).fill(1),
};
const next = {
  ...previous,
  epoch: 2,
  dataKey: new Uint8Array(32).fill(2),
};
const account = {
  type: "account.create",
  body: {
    name: "Synthetic",
    kind: "current",
    startingBalance: 0,
    startingDate: "2026-12-01",
    sortOrder: 0,
  },
} as const;

const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const close of cleanup.splice(0).reverse()) close();
});

function phone() {
  const raw = new DatabaseSync(":memory:");
  cleanup.push(() => raw.close());
  let fault = "";
  function fail(point: string) {
    if (fault !== point) return;
    fault = "";
    throw new Error(point);
  }
  const db: StoreDb = {
    async execAsync(sql) {
      raw.exec(sql);
    },
    async runAsync(sql, ...params) {
      raw.prepare(sql).run(...(params as SQLInputValue[]));
      if (sql === "DELETE FROM journal") fail("remove");
    },
    async getAllAsync<T>(sql: string, ...params: unknown[]) {
      return raw.prepare(sql).all(...(params as SQLInputValue[])) as T[];
    },
    async withTransactionAsync(task) {
      raw.exec("BEGIN");
      try {
        await task();
        raw.exec("COMMIT");
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
    },
  };
  let saved: DataKeyEntry | null = previous;
  let staged: DataKeyEntry | null = null;
  let step: RotationState | null = {
    pocketId: next.pocketId,
    step: "switch",
    epoch: next.epoch,
    dataKey: next.dataKey,
    uploaded: 0,
    newWords: null,
  };
  const uploaded: number[] = [];
  const provider = {} as CryptoProvider;
  const unexpected = async (): Promise<never> => {
    throw new Error("unexpected call");
  };
  function boot(atSave?: (saved: boolean) => Promise<void>) {
    // A rejected save can leave this process's cache behind durable storage.
    let cached = saved;
    const adapter = createSqliteAdapter(db);
    const c = createLocalController({
      adapter: async () => ({
        ...adapter,
        readPref: async (name) => {
          fail("preflight");
          return adapter.readPref(name);
        },
        asides: async () => {
          fail("closed");
          return adapter.asides();
        },
        readMeta: async () => {
          fail("open");
          return adapter.readMeta();
        },
      }),
      keys: {
        read: async () => cached,
        save: async (entry) => {
          await atSave?.(false);
          fail("save");
          saved = entry;
          await atSave?.(true);
          fail("saved");
          cached = entry;
        },
        remove: unexpected,
        stage: async (entry) => {
          fail("stage");
          staged = entry;
        },
        staged: async () => staged,
        unstage: async () => {
          staged = null;
        },
      },
      provider,
      relay: { pull: unexpected, push: unexpected },
      today: () => "2026-12-13" as IsoDate,
      wallMs: () => 1_790_000_000_000,
      newId: () => "01939a00-0000-7000-8000-000000000003" as Id,
    });
    c.setOnline(false);
    const stop = () => {
      c.sync()?.stop();
      const p = c.getPhase();
      if (p.phase === "ready") p.store.close();
    };
    cleanup.push(stop);
    return { c, adapter, stop };
  }
  async function resume(c: LocalController) {
    expect(
      launchAction({
        signedIn: true,
        phase: c.getPhase().phase,
        rotation: step?.step ?? null,
        migration: "no",
      }),
    ).toBe("resumeRotation");
    if (!step) throw new Error("no pending switch");
    await rotateKey(
      {
        provider,
        pocketId: previous.pocketId,
        records: () => {
          const p = c.getPhase();
          return p.phase === "ready"
            ? RECORD_KINDS.flatMap(
                (kind) => p.store.state.records(kind) as readonly LocalRecord[],
              )
            : null;
        },
        carried: async () => {
          const p = c.getPhase();
          return p.phase === "ready" ? p.store.carried() : null;
        },
        held: async () => saved && { epoch: saved.epoch, proof: "proof" },
        save: async (state) => {
          step = state;
        },
        words: unexpected,
        keepWords: unexpected,
        switchKey: async (key, seed) => {
          await c.switchKey({ ...previous, ...key }, seed);
        },
        api: {
          me: unexpected,
          keysRotate: unexpected,
          keysEnvelopeGet: unexpected,
          keysEnvelopePut: unexpected,
          syncPull: unexpected,
          // A resumed switch asks first that its key is still the Pocket's.
          devicesKey: async () => ({ confirmed: true, allUpdated: true }),
          syncPush: async ({ body }) => {
            fail("upload");
            uploaded.push(...body.records.map((r) => r.epoch));
            return { seq: uploaded.length, superseded: [] };
          },
        },
      },
      step,
    );
  }
  return {
    boot,
    resume,
    uploaded,
    failOnce: (at: string) => {
      fault = at;
    },
    pending: () => step?.step,
    key: () => saved,
    setKey: (entry: DataKeyEntry) => {
      saved = entry;
    },
  };
}

function active(c: LocalController) {
  const p = c.getPhase();
  if (p.phase !== "ready") throw new Error(p.phase);
  return p.store;
}

it.each([
  "upload",
  "preflight",
  "closed",
  "stage",
  "remove",
  "save",
  "saved",
  "open",
])(
  "resumes the saved switch after failure at %s and a fresh controller",
  async (at) => {
    const f = phone();
    const first = f.boot();
    await first.c.open();
    const original = active(first.c);
    await original.run(account);
    const count = await first.c.unsentCount();
    expect(count).toBeGreaterThan(0);
    const sent = Array(count).fill(2);
    const visible: number[] = [];
    first.c.subscribe(() => {
      const p = first.c.getPhase();
      if (p.phase === "ready") visible.push(p.store.meta.epoch);
    });
    f.failOnce(at);
    await expect(f.resume(first.c)).rejects.toThrow(at);
    await first.c.open();
    expect(f.pending()).toBe("switch");
    const beforeClose = at === "upload" || at === "preflight";
    const kept =
      beforeClose || at === "closed" || at === "stage" || at === "remove";
    expect(f.uploaded).toEqual(at === "upload" ? [] : sent);
    if (kept) {
      expect(active(first.c).meta.epoch).toBe(1);
      expect(active(first.c).state.all("account")).toHaveLength(1);
      expect(await first.c.unsentCount()).toBe(count);
      expect(active(first.c) === original).toBe(beforeClose);
    } else {
      expect(visible).not.toContain(1);
      // The store and its next key are both there: it opens with it.
      expect(active(first.c).meta.epoch).toBe(2);
      expect(active(first.c).state.all("account")).toHaveLength(1);
    }
    first.stop();
    const restart = f.boot();
    await restart.c.open();
    expect(active(restart.c).meta.epoch).toBe(kept ? 1 : 2);
    expect(active(restart.c).state.all("account")).toHaveLength(1);
    await f.resume(restart.c);
    expect(active(restart.c).state.all("account")).toHaveLength(1);
    expect(f.pending()).toBeUndefined();
    expect(active(restart.c).meta.epoch).toBe(2);
    expect(await restart.c.unsentCount()).toBe(0);
    // Sent again by the resume: the relay keeps the same version once.
    expect(f.uploaded).toEqual(at === "upload" ? sent : [...sent, ...sent]);
  },
);

it("does not restore a same-Pocket waiting copy into the replacement", async () => {
  const f = phone();
  const { c, adapter } = f.boot();
  await c.open();
  await active(c).run(account);
  c.sync()?.stop();
  active(c).close();
  const count = await adapter.outboxCount();
  expect(count).toBeGreaterThan(0);
  const name = await adapter.moveAside("key_missing");
  await adapter.writePref(`syncStopped:${previous.pocketId}`, "1");
  const second = f.boot();
  await second.c.open();
  expect(await second.c.unsentCount()).toBe(count);
  await f.resume(second.c);
  const replacement = active(second.c);
  expect(replacement.meta.epoch).toBe(2);
  expect(replacement.outboxCount).toBe(0);
  expect(await second.c.unsentCount()).toBe(count);
  expect(await adapter.asides()).toMatchObject([
    { name, restoredAt: null, outbox: count },
  ]);
});

it("rolls back changes to the stopped copy if removing the live store fails", async () => {
  const f = phone();
  const { c, adapter } = f.boot();
  await c.open();
  await active(c).run(account);
  const count = await c.unsentCount();
  expect(count).toBeGreaterThan(0);
  await c.setAside(previous);
  expect(await c.unsentRecords()).toHaveLength(count);
  f.failOnce("remove");
  await expect(f.resume(c)).rejects.toThrow("remove");
  await c.open();
  expect(await c.unsentRecords()).toHaveLength(count);
  expect((await adapter.asides())[0].outbox).toBe(count);
  await f.resume(c);
  expect(await c.unsentRecords()).toHaveLength(count);
  expect(f.uploaded).toEqual([]);
});

// Suspend the first instance at an exact commit boundary: no rejection,
// cleanup or automatic reopen from it can repair the state seen by startup.
it.each([false, true])(
  "cold start with the live store removed and settings committed = %s",
  async (saved) => {
    const f = phone();
    const cut = Promise.withResolvers<void>();
    const first = f.boot(async (committed) => {
      if (committed !== saved) return;
      cut.resolve();
      await new Promise(() => {});
    });
    await first.c.open();
    const old = active(first.c);
    await old.run(account);
    const count = await first.c.unsentCount();
    const phases: string[] = [];
    first.c.subscribe(() => phases.push(first.c.getPhase().phase));
    void f.resume(first.c).catch(cut.reject);
    await cut.promise;
    expect(f.uploaded).toEqual(Array(count).fill(2));
    expect.soft(phases.at(-1)).toBe("opening");
    expect(first.c.sync()).toBeNull();
    expect(await old.run(account)).toMatchObject({ error: "conflict" });
    expect(await first.adapter.outboxCount()).toBe(0);
    const restart = f.boot();
    await restart.c.open();
    expect(active(restart.c).meta.epoch).toBe(2);
    expect(active(restart.c).state.all("account")).toHaveLength(1);
    await f.resume(restart.c);
    expect(active(restart.c).meta.epoch).toBe(2);
    expect(f.pending()).toBeUndefined();
    expect(f.uploaded).toEqual(Array(2 * count).fill(2));
  },
);

it.each([false, true])(
  "finishes a switch the version before left between the store and the key (key saved = %s)",
  async (keySaved) => {
    const f = phone();
    const { c, adapter, stop } = f.boot();
    await c.open();
    await active(c).run(account);
    stop();
    // That version removed the store first, with nothing in its place, then
    // saved the key; its rows were all on the relay.
    await adapter.removeStore({
      target: `${next.pocketId}:2`,
      outboxes: new Map(),
    });
    if (keySaved) f.setKey(next);
    const restart = f.boot();
    await restart.c.open();
    if (!keySaved) {
      expect(restart.c.getPhase().phase).toBe("keyMissing");
      await expect(restart.c.startWithKey(previous)).rejects.toThrow("pending");
      await expect(restart.c.switchKey(previous, null)).rejects.toThrow(
        "pending",
      );
      expect(restart.c.sync()).toBeNull();
    }
    await f.resume(restart.c);
    expect(active(restart.c).meta.epoch).toBe(2);
    expect(f.pending()).toBeUndefined();
  },
);

it("opens with the accepted key after a refused first envelope was replaced at the same epoch", async () => {
  const f = phone();
  const first = f.boot();
  await first.c.open();
  await first.c.setFirstEnvelope(previous.pocketId, "refused");
  const accepted = { ...next, epoch: previous.epoch };
  f.failOnce("save");
  const seed = await seedOf(active(first.c), accepted);
  await expect(first.c.switchKey(accepted, seed)).rejects.toThrow("save");
  await first.c.open();
  expect(f.key()?.dataKey).toEqual(accepted.dataKey);
  first.stop();
  const restart = f.boot();
  await restart.c.open();
  expect(active(restart.c).meta.epoch).toBe(accepted.epoch);
  expect(restart.c.firstEnvelope()).toBeNull();
});

it("refuses a switch for a different Pocket before closing the live store", async () => {
  const f = phone();
  const { c } = f.boot();
  await c.open();
  const source = active(c);
  await source.run(account);
  await expect(
    c
      .switchKey(
        { ...next, pocketId: previous.deviceId },
        await seedOf(source, next),
      )
      .then(() => "switched"),
  ).rejects.toThrow("changed");
  expect(active(c)).toBe(source);
  expect(await c.unsentCount()).toBeGreaterThan(0);
});

it("keeps the open store when no records are given for its new key", async () => {
  const f = phone();
  const { c } = f.boot();
  await c.open();
  const source = active(c);
  await source.run(account);
  await expect(c.switchKey(next, null)).rejects.toThrow("still here");
  expect(active(c)).toBe(source);
  expect(f.key()?.epoch).toBe(1);
});
