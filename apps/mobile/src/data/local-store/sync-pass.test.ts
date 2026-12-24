// The sync-pass (Phase 7, Task Y1; Review Focus 1): the store and the
// runner against a relay that keeps the newest version per slot, on the
// cases the earlier lanes tested only one at a time. Two phones making the
// Pocket's key at the same moment (the first envelope's 409), a 60-day
// absence over a year of data, a new device's first sync of a year, the
// conflict note on the overwritten side only, the 12 words' join and the
// first-sync state, a stopped aside's unsent changes in the plain export.
import { DatabaseSync } from "node:sqlite";
import {
  ApiError,
  base64urlToBytes,
  bytesToBase64url,
  bytesToHex,
  type CommandInput,
  deriveKeys,
  type Id,
  type IsoDate,
  type LocalRecord,
  LocalStore,
  leftToSpend,
  type MeResponse,
  type MonthKey,
  monthInputFor,
  type Note,
  RECORD_KINDS,
  type SealedRecordWire,
  type SealedRow,
  sealRecord,
  slotOf,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { recordsFromWorld } from "@pocket/shared/fixtures/state-from-world";
import {
  SYNTHETIC_YEAR,
  syntheticYear,
} from "@pocket/shared/fixtures/synthetic-year";
import { afterEach, describe, expect, it } from "vitest";
import {
  type FirstRunDeps,
  NotNewPocketError,
  startPocket,
} from "@/keys/first-run";
import { firstSyncShows } from "@/keys/first-sync";
import { takeHandover } from "@/keys/handover";
import { createKeyWork } from "@/keys/key-work";
import { createLocalController, type LocalController } from "./controller";
import { createKeyStore, type SecureStoreLike } from "./key-store";
import { createSqliteAdapter } from "./sqlite-adapter";
import {
  createSyncRunner,
  type RelayApi,
  type SyncRunner,
} from "./sync-runner";
import {
  FakeRelay,
  OTHER_DEVICE_ID,
  provider,
  seedOf,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
  testKeys,
} from "./test-support";

const YEAR_TODAY = SYNTHETIC_YEAR.today;
const YEAR_MS = Date.parse(`${YEAR_TODAY}T10:00:00.000Z`);
const DAY_MS = 86_400_000;
/** A year sealed and synced: seconds on a loaded machine (the checks run packages in parallel). */
const SLOW = 60_000;

const live: { stop(): void }[] = [];
const stores: LocalStore[] = [];
afterEach(() => {
  for (const r of live.splice(0)) r.stop();
  for (const s of stores.splice(0)) s.close();
});

function secure(): SecureStoreLike {
  const items = new Map<string, string>();
  return {
    getItemAsync: async (k) => items.get(k) ?? null,
    setItemAsync: async (k, v) => {
      items.set(k, v);
    },
    deleteItemAsync: async (k) => {
      items.delete(k);
    },
  };
}

/** A phone: its own database and SecureStore, the shared relay. */
function phone(
  deviceId: Id,
  relay: FakeRelay,
  clock = { ms: Date.parse("2026-12-14T10:00:00.000Z") },
): LocalController {
  let n = 0;
  const c = createLocalController({
    adapter: async () =>
      createSqliteAdapter(testDb(new DatabaseSync(":memory:"))),
    keys: createKeyStore(secure()),
    provider,
    relay: {
      pull: async (after) => relay.pull(after),
      push: async (rows) => relay.push(rows),
    },
    wallMs: () => clock.ms++,
    today: () => "2026-12-14" as IsoDate,
    newId: () =>
      `01939a00-0000-7000-8000-${deviceId.slice(-4)}${(++n).toString(16).padStart(8, "0")}` as Id,
  });
  live.push({ stop: () => c.sync()?.stop() });
  return c;
}

const account = (name: string): CommandInput => ({
  type: "account.create",
  body: {
    name,
    kind: "current",
    startingBalance: 10_000,
    startingDate: "2026-12-01",
    sortOrder: 0,
  },
});

const ready = (c: LocalController): LocalStore => {
  const p = c.getPhase();
  if (p.phase !== "ready") throw new Error(`not ready: ${p.phase}`);
  return p.store;
};

const recordsOf = (store: LocalStore): LocalRecord[] =>
  RECORD_KINDS.flatMap((k) => store.state.records(k) as LocalRecord[]);

const names = (store: LocalStore) =>
  store.state
    .all("account")
    .map((a) => a.name)
    .sort();

/** Waits until `check` holds (the first run's steps run in the background). */
async function until(check: () => boolean, what: string) {
  for (let i = 0; i < 400; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error(`timed out: ${what}`);
}

describe("two phones make the Pocket's key at the same moment (first envelope, 409)", () => {
  it(
    "the relay keeps one envelope; nothing sealed with the refused key reaches it, nothing is quarantined, and the refused phone's writes arrive after it pairs",
    async () => {
      const relay = new FakeRelay();
      let envelope: { epoch: number; blob: string } | null = null;
      const gates = new Map<Id, () => void>();
      const waiting = new Map<Id, Promise<void>>();
      for (const id of [TEST_DEVICE_ID, OTHER_DEVICE_ID]) {
        waiting.set(id, new Promise((r) => gates.set(id, r)));
      }

      const keysApiOf = (deviceId: Id) => ({
        me: async () =>
          ({
            deviceId,
            // Each phone's `GET me` was read before the other registered.
            devices: [],
            pocket: {
              id: TEST_POCKET_ID,
              keyEpoch: 1,
              pendingKeyEpoch: null,
              syncMode: "cloud",
              homeDevice: null,
            },
          }) as unknown as MeResponse,
        devicesRegister: async () => {
          throw new Error("registered already");
        },
        keysEnvelopeGet: async () => ({
          envelope: envelope && {
            kind: "recovery" as const,
            ...envelope,
            createdAt: "2026-12-14T10:00:00.000Z",
          },
        }),
        // No `replaces`: the relay takes a Pocket's first envelope once.
        keysEnvelopePut: async ({
          body,
        }: {
          body: { epoch: number; blob: string };
        }) => {
          await waiting.get(deviceId);
          if (envelope !== null) throw new ApiError(409, "conflict", "taken");
          envelope = { epoch: body.epoch, blob: body.blob };
          return { ok: true };
        },
        legacyExport: async () => {
          throw new ApiError(403, "forbidden", "not the owner");
        },
        pocketSyncMode: async () => ({}),
        syncPull: async () => ({ records: [], seq: 0, more: false }),
        syncPush: async ({
          body,
        }: {
          body: { records: SealedRecordWire[] };
        }) => {
          const answer = relay.push(
            body.records.map((r) => ({
              slot: base64urlToBytes(r.slot),
              epoch: r.epoch,
              hlc: r.hlc,
              blob: base64urlToBytes(r.blob),
            })),
          );
          return {
            seq: answer.seq,
            superseded: answer.superseded.map((s) => ({
              slot: bytesToBase64url(s.slot),
              hlc: s.hlc,
            })),
          };
        },
      });

      type Phone = {
        id: Id;
        c: LocalController;
        words: { pocketId: Id; words: string[] } | null;
        key: { dataKey: Uint8Array; epoch: number } | null;
        run: Promise<unknown>;
      };
      const start = (id: Id): Phone => {
        const c = phone(id, relay);
        const p: Phone = {
          id,
          c,
          words: null,
          key: null,
          run: Promise.resolve(),
        };
        const deps = {
          provider,
          api: keysApiOf(id),
          label: "Pixel",
          deviceKeys: { read: async () => null, keep: async () => {} },
          vault: {
            read: async () =>
              p.words ? { words: p.words.words, noted: false } : null,
            keep: async (pocketId: Id, words: string[]) => {
              p.words = { pocketId, words };
            },
          },
          currentKey: async () => p.key,
          startWithKey: async (entry: {
            pocketId: Id;
            deviceId: Id;
            dataKey: Uint8Array;
            epoch: number;
          }) => {
            p.key = { dataKey: entry.dataKey, epoch: entry.epoch };
            await c.startWithKey(entry);
          },
          setSyncMode: (mode: "cloud" | "local") => c.setSyncMode(mode),
          firstEnvelope: (pocketId: Id, state: "pending" | "refused" | null) =>
            c.setFirstEnvelope(pocketId, state),
          choice: "synced",
        } as unknown as FirstRunDeps;
        p.run = startPocket(deps).then(
          (r) => r,
          (e: unknown) => e,
        );
        return p;
      };

      const a = start(TEST_DEVICE_ID);
      const b = start(OTHER_DEVICE_ID);
      await until(
        () =>
          a.c.getPhase().phase === "ready" && b.c.getPhase().phase === "ready",
        "both stores open",
      );
      // Each phone writes before its envelope is answered; each syncs (the
      // push waits, the pull runs).
      await ready(a.c).run(account("Compte courant"));
      await ready(b.c).run(account("Livret A"));
      await a.c.sync()?.settled();
      await b.c.sync()?.settled();
      expect(relay.slots.size).toBe(0);

      // A's envelope lands first; B's is refused.
      gates.get(a.id)?.();
      expect(await a.run).toMatchObject({ pocketId: TEST_POCKET_ID });
      gates.get(b.id)?.();
      expect(await b.run).toBeInstanceOf(NotNewPocketError);
      expect(a.c.firstEnvelope()).toBeNull();
      expect(b.c.firstEnvelope()).toBe("refused");

      await a.c.sync()?.settled();
      await b.c.sync()?.syncNow();
      await b.c.sync()?.settled();
      // Only A's key on the relay: A's rows, none of B's.
      const aKeys = await deriveKeys(provider, a.key?.dataKey as Uint8Array, 1);
      const aSlot = await slotOf(
        provider,
        aKeys,
        "account",
        ready(a.c).state.all("account")[0]?.id as Id,
      );
      expect([...relay.slots.keys()]).toContain(bytesToHex(aSlot));
      const bAccount = ready(b.c)
        .state.all("account")
        .find((x) => x.name === "Livret A");
      const bKeys = await deriveKeys(provider, b.key?.dataKey as Uint8Array, 1);
      const bSlot = await slotOf(
        provider,
        bKeys,
        "account",
        bAccount?.id as Id,
      );
      expect([...relay.slots.keys()]).not.toContain(bytesToHex(bSlot));

      // B pairs (a code from A): its records go up under A's key, its store
      // opens under it.
      await takeHandover(
        {
          provider,
          api: keysApiOf(b.id),
          work: createKeyWork(),
          device: async () => ({ pocketId: TEST_POCKET_ID, deviceId: b.id }),
          currentKey: async () => ({
            pocketId: TEST_POCKET_ID,
            epoch: 1,
            dataKey: b.key?.dataKey as Uint8Array,
          }),
          carried: async () => ready(b.c).carried(),
          openRecords: () => recordsOf(ready(b.c)),
          firstEnvelopeRefused: () => b.c.firstEnvelope() === "refused",
          copyStopped: async () => false,
          setAside: async () => {
            throw new Error("not a stopped copy");
          },
          vault: {
            read: async () =>
              b.words ? { words: b.words.words, noted: false } : null,
            forget: async () => {
              b.words = null;
            },
            doubt: async () => {},
          },
          switchStore: async (entry) => {
            await b.c.wipe();
            await b.c.startWithKey(entry);
          },
          startWithKey: async (entry) => {
            await b.c.startWithKey(entry);
          },
        },
        { dataKey: a.key?.dataKey as Uint8Array, epoch: 1 },
      );
      await b.c.sync()?.settled();
      await a.c.sync()?.syncNow();
      await a.c.sync()?.settled();

      expect(names(ready(a.c))).toEqual(["Compte courant", "Livret A"]);
      expect(names(ready(b.c))).toEqual(["Compte courant", "Livret A"]);
      expect(a.c.getSyncStatus().quarantine).toBe(0);
      expect(b.c.getSyncStatus().quarantine).toBe(0);
      expect(b.c.firstEnvelope()).toBeNull();
      // Its own words are kept: only words that open the envelope replace them.
      expect(b.words).not.toBeNull();
      // Every row on the relay opens with A's key.
      const opened = await LocalStore.open(
        createSqliteAdapter(testDb(new DatabaseSync(":memory:"))),
        provider,
        aKeys,
        {
          pocketId: TEST_POCKET_ID,
          deviceId: "01939a00-0000-7000-8000-00000000c003" as Id,
          wallMs: () => Date.now(),
          today: () => "2026-12-14" as IsoDate,
          newId: () => {
            throw new Error("no writes");
          },
        },
      );
      stores.push(opened);
      const page = relay.pull(0);
      await opened.applyPulled(page.records, page.seq, { complete: true });
      expect(opened.quarantineCount).toBe(0);
      expect(names(opened)).toEqual(["Compte courant", "Livret A"]);
    },
    SLOW,
  );
});

// --- a year of data ----------------------------------------------------------

/** The synthetic year, sealed once under the test key: what the relay holds. */
const yearRows: Promise<SealedRow[]> = (async () => {
  const keys = await testKeys();
  return Promise.all(
    recordsFromWorld(syntheticYear(1)).map(async (r) => {
      const slot = await slotOf(provider, keys, r.kind, r.id);
      return {
        slot,
        epoch: keys.epoch,
        hlc: r.hlc,
        blob: await sealRecord(
          provider,
          keys,
          { pocketId: TEST_POCKET_ID, slot, hlc: r.hlc },
          r,
        ),
      };
    }),
  );
})();

type Device = {
  store: LocalStore;
  runner: SyncRunner;
  clock: { ms: number };
};

async function device(
  deviceId: Id,
  api: RelayApi,
  clock = { ms: YEAR_MS },
): Promise<Device> {
  const adapter = createSqliteAdapter(testDb(new DatabaseSync(":memory:")));
  let n = 0;
  const store = await LocalStore.open(adapter, provider, await testKeys(), {
    pocketId: TEST_POCKET_ID,
    deviceId,
    wallMs: () => clock.ms++,
    today: () => new Date(clock.ms).toISOString().slice(0, 10) as IsoDate,
    newId: () =>
      `01939a00-0000-7000-8000-${deviceId.slice(-4)}${(++n).toString(16).padStart(8, "0")}` as Id,
  });
  stores.push(store);
  const runner = createSyncRunner({
    store,
    relay: api,
    outboxCount: () => adapter.outboxCount(),
    syncMode: () => "cloud",
    now: () => clock.ms,
  });
  live.push(runner);
  return { store, runner, clock };
}

const relayOf = (relay: FakeRelay): RelayApi => ({
  pull: async (after) => relay.pull(after),
  push: async (rows) => relay.push(rows),
});

const MONTHS: MonthKey[] = [
  "2026-07",
  "2026-08",
  "2026-09",
  "2026-10",
  "2026-11",
  "2026-12",
  "2027-01",
  "2027-02",
  "2027-03",
  "2027-04",
  "2027-05",
  "2027-06",
] as MonthKey[];

/** Every month's left to spend and every account's records, comparable. */
function figures(store: LocalStore) {
  return MONTHS.map(
    (m) => leftToSpend(monthInputFor(store.state, m), YEAR_TODAY).leftToSpend,
  );
}

const spend = (id: Id, amount: number, date: string): CommandInput => ({
  type: "transaction.upsert",
  id,
  body: {
    type: "expense",
    amount,
    date: date as IsoDate,
    accountId: X.accounts.compteCourant,
    lineId: X.lines.courses,
    tags: [],
  },
});

describe("a year of data", () => {
  it(
    "a new device's first sync of a year shows its progress, then finishes with every record and the same figures",
    async () => {
      const relay = new FakeRelay();
      relay.push(await yearRows);
      relay.pageSize = 500;
      const fresh = await device(OTHER_DEVICE_ID, relayOf(relay));
      const seen: (number | null)[] = [];
      fresh.runner.subscribe(() => {
        const s = fresh.runner.getStatus();
        if (s.progress != null) seen.push(s.progress);
      });
      expect(fresh.runner.getStatus().pulled).toBe(false);
      const started = performance.now();
      await fresh.runner.syncNow();
      const ms = performance.now() - started;

      expect(seen.length).toBeGreaterThan(2);
      for (let i = 1; i < seen.length; i++) {
        expect(seen[i]).toBeGreaterThan(seen[i - 1] as number);
      }
      expect(fresh.runner.getStatus()).toMatchObject({
        state: "idle",
        pulled: true,
        progress: null,
        quarantine: 0,
      });
      expect(fresh.store.cursor).toBe(relay.seq);
      expect(recordsOf(fresh.store)).toHaveLength((await yearRows).length);
      // Node, this machine: a scale, not a budget (the gate measures phones).
      console.log(
        `Y1 first sync: ${(await yearRows).length} records in ${Math.round(ms)} ms`,
      );
    },
    SLOW,
  );

  it(
    "a 60-day absence: the phone pulls two months of the other's writes, sends its own, and both converge to the cent",
    async () => {
      const relay = new FakeRelay();
      relay.push(await yearRows);
      const home = await device(TEST_DEVICE_ID, relayOf(relay));
      const away = await device(OTHER_DEVICE_ID, relayOf(relay));
      await home.runner.syncNow();
      await away.runner.syncNow();
      expect(figures(away.store)).toEqual(figures(home.store));

      // 60 days: the home writes every day (and deletes one in ten); the
      // phone away writes offline, one of them on a record the home deletes.
      const shared = "0195aaaa-0000-7000-8000-0000000000aa" as Id;
      await home.store.run(spend(shared, 1_000, "2027-06-02"));
      await home.runner.syncNow();
      await away.runner.syncNow();
      for (let day = 0; day < 60; day++) {
        home.clock.ms += DAY_MS;
        const id =
          `0195bbbb-0000-7000-8000-${day.toString(16).padStart(12, "0")}` as Id;
        await home.store.run(spend(id, 100 + day, "2027-06-10"));
        if (day % 10 === 9) {
          await home.store.run({ type: "transaction.delete", id });
        }
        await home.runner.syncNow();
      }
      for (let i = 0; i < 5; i++) {
        const id =
          `0195cccc-0000-7000-8000-${i.toString(16).padStart(12, "0")}` as Id;
        await away.store.run(spend(id, 2_000 + i, "2027-06-20"));
      }
      await away.store.run(spend(shared, 1_500, "2027-06-02"));
      await home.store.run({ type: "transaction.delete", id: shared });
      await home.runner.syncNow();

      // Back after 60 days, its clock with them.
      away.clock.ms = home.clock.ms;
      await away.runner.syncNow();
      await home.runner.syncNow();
      await away.runner.syncNow();

      expect(away.runner.getStatus()).toMatchObject({
        state: "idle",
        outbox: 0,
      });
      expect(home.runner.getStatus()).toMatchObject({
        state: "idle",
        outbox: 0,
      });
      expect(JSON.stringify(recordsOf(away.store))).toBe(
        JSON.stringify(recordsOf(home.store)),
      );
      expect(figures(away.store)).toEqual(figures(home.store));
      // Each write once: 60 of the home's (6 deleted), 5 of the phone's.
      const tx = (id: string) =>
        home.store.state.all("transaction").filter((t) => t.id.startsWith(id));
      expect(tx("0195bbbb")).toHaveLength(54);
      expect(tx("0195cccc")).toHaveLength(5);
    },
    SLOW,
  );
});

describe("the conflict note (_Modifiée ailleurs, puis remplacée par cette version._)", () => {
  const TX = "0195dddd-0000-7000-8000-000000000001" as Id;
  const conflicts = (notes: Note[][]) =>
    notes.flat().filter((n) => n.code === "conflict");

  async function pair() {
    const relay = new FakeRelay();
    relay.push(await yearRows);
    const a = await device(TEST_DEVICE_ID, relayOf(relay));
    const b = await device(OTHER_DEVICE_ID, relayOf(relay));
    await a.runner.syncNow();
    await b.runner.syncNow();
    const line = (amount: number) => spend(TX, amount, "2027-06-12");
    const first = await a.store.run(line(1_000));
    if ("error" in first) throw new Error(first.message);
    await a.runner.syncNow();
    await b.runner.syncNow();
    const notesA: Note[][] = [];
    const notesB: Note[][] = [];
    a.store.subscribe((n) => notesA.push([...n]));
    b.store.subscribe((n) => notesB.push([...n]));
    return { a, b, line, notesA, notesB };
  }

  it(
    "both edit offline, the later edit wins: only the phone whose unsent edit was replaced gets the note",
    async () => {
      const { a, b, line, notesA, notesB } = await pair();
      await b.store.run(line(2_000));
      a.clock.ms += 60_000;
      await a.store.run(line(3_000));
      await a.runner.syncNow();
      await b.runner.syncNow();
      await a.runner.syncNow();

      expect(conflicts(notesB)).toEqual([
        { code: "conflict", kind: "transaction", id: TX },
      ]);
      expect(conflicts(notesA)).toEqual([]);
      expect(a.store.state.get("transaction", TX)?.amount).toBe(3_000);
      expect(b.store.state.get("transaction", TX)?.amount).toBe(3_000);
    },
    SLOW,
  );

  it(
    "the losing push (superseded at the relay): the note on the pusher only",
    async () => {
      const { a, b, line, notesA, notesB } = await pair();
      await b.store.run(line(2_000));
      a.clock.ms += 60_000;
      await a.store.run(line(3_000));
      await a.runner.syncNow();
      // B pushes its older edit, which the relay refuses, then pulls the winner.
      await b.runner.syncNow();
      await a.runner.syncNow();
      expect(conflicts(notesB)).toHaveLength(1);
      expect(conflicts(notesA)).toEqual([]);
    },
    SLOW,
  );

  it(
    "an edit that wins everywhere gives no note at all",
    async () => {
      const { a, b, line, notesA, notesB } = await pair();
      await b.store.run(line(2_000));
      await b.runner.syncNow();
      await a.runner.syncNow();
      expect(conflicts(notesA)).toEqual([]);
      expect(conflicts(notesB)).toEqual([]);
      expect(a.store.state.get("transaction", TX)?.amount).toBe(2_000);
    },
    SLOW,
  );
});

describe("_J’ai mes 12 mots_ on the phone", () => {
  it(
    "the key from the words opens an empty store that shows the first sync until it has pulled to the end",
    async () => {
      const relay = new FakeRelay();
      relay.push(await yearRows);
      relay.pageSize = 500;
      const c = phone(OTHER_DEVICE_ID, relay);
      expect(await c.open()).toEqual({ phase: "noKey" });
      // `unlockWithWords` → `startWithHandover` → `startWithKey`, no store open.
      const shows: boolean[] = [];
      c.subscribe(() => shows.push(firstSyncShows(c.getSyncStatus())));
      await c.startWithKey({
        pocketId: TEST_POCKET_ID,
        deviceId: OTHER_DEVICE_ID,
        epoch: 1,
        dataKey: TEST_DATA_KEY,
      });
      expect(firstSyncShows(c.getSyncStatus())).toBe(true);
      await c.sync()?.settled();
      expect(shows).toContain(true);
      expect(firstSyncShows(c.getSyncStatus())).toBe(false);
      expect(c.getSyncStatus().pulled).toBe(true);
    },
    SLOW,
  );
});

describe("a stopped copy set aside (Android)", () => {
  it(
    "its unsent changes are in the unsent export, read from the aside",
    async () => {
      const relay = new FakeRelay();
      const c = phone(TEST_DEVICE_ID, relay);
      const entry = {
        pocketId: TEST_POCKET_ID,
        deviceId: TEST_DEVICE_ID,
        epoch: 1,
        dataKey: TEST_DATA_KEY,
      };
      const store = await c.startWithKey(entry);
      await store.run(account("Compte courant"));
      await c.sync()?.settled();
      // Sync went off elsewhere: this phone's next change stays here.
      await c.setPocketPref("syncStopped", "1");
      await c.setSyncMode("local");
      await store.run(account("Livret A"));
      await c.sync()?.settled();
      expect(await c.unsentCount()).toBe(1);

      const pushed = relay.pushes.flat().length;
      // Sync back on; the phone pairs anew and gets the key (here a new epoch).
      const other = new Uint8Array(32).fill(9);
      await c.setAside({ ...entry, epoch: 2, dataKey: other });
      await c.sync()?.settled();
      expect(await c.unsentCount()).toBe(1);
      const unsent = await c.unsentRecords();
      expect(
        unsent
          .filter((r) => r.kind === "account")
          .map((r) => (r.data as { name: string }).name),
      ).toEqual(["Livret A"]);
      // Never pushed.
      expect(relay.pushes.flat().length).toBe(pushed);
      expect(names(ready(c))).toEqual([]);
    },
    SLOW,
  );

  it(
    "a key move later (rotation, handover) keeps them: counted, sealed again, exportable",
    async () => {
      const relay = new FakeRelay();
      const c = phone(TEST_DEVICE_ID, relay);
      const entry = {
        pocketId: TEST_POCKET_ID,
        deviceId: TEST_DEVICE_ID,
        epoch: 1,
        dataKey: TEST_DATA_KEY,
      };
      const store = await c.startWithKey(entry);
      await store.run(account("Compte courant"));
      await c.sync()?.settled();
      await c.setPocketPref("syncStopped", "1");
      await c.setSyncMode("local");
      await store.run(account("Livret A"));
      await store.run(account("Livret B"));
      await store.run(account("PEL"));
      await c.sync()?.settled();
      expect(await c.unsentCount()).toBe(3);
      const pushed = relay.pushes.flat().length;

      // The phone pairs anew while its copy is stopped (same epoch here).
      const paired = { ...entry, dataKey: new Uint8Array(32).fill(9) };
      await c.setAside(paired);
      await c.sync()?.settled();
      expect(await c.unsentCount()).toBe(3);

      // Later another device marks a device lost: the epoch-2 key comes,
      // and the store moves to it (`switchStore` in keys/services.ts).
      const rotated = {
        ...entry,
        epoch: 2,
        dataKey: new Uint8Array(32).fill(7),
      };
      await c.switchKey(rotated, await seedOf(ready(c), rotated));
      await c.sync()?.settled();
      expect(await c.unsentCount()).toBe(3);
      const unsent = await c.unsentRecords();
      expect(
        unsent
          .filter((r) => r.kind === "account")
          .map((r) => (r.data as { name: string }).name)
          .sort(),
      ).toEqual(["Livret A", "Livret B", "PEL"]);
      // Never pushed; the new store opens under the new key, empty.
      expect(relay.pushes.flat().length).toBe(pushed);
      expect(names(ready(c))).toEqual([]);
    },
    SLOW,
  );
});

// --- Y2: never interrupt ------------------------------------------------------

describe("a sync never interrupts (Android)", () => {
  it(
    "a pull leaves the record a screen holds as it was: the store replaces records, never changes one in place",
    async () => {
      const relay = new FakeRelay();
      relay.push(await yearRows);
      const here = await device(TEST_DEVICE_ID, relayOf(relay));
      const there = await device(OTHER_DEVICE_ID, relayOf(relay));
      await here.runner.syncNow();
      await there.runner.syncNow();
      const TX = "0195eeee-0000-7000-8000-000000000001" as Id;
      await there.store.run(spend(TX, 1_000, "2027-06-12"));
      await there.runner.syncNow();
      await here.runner.syncNow();

      // The line editor (or Add in edit mode) opened on it: its draft starts
      // from this object.
      const held = here.store.state.get("transaction", TX);
      const before = structuredClone(held);
      there.clock.ms += 60_000;
      await there.store.run(spend(TX, 2_500, "2027-06-13"));
      await there.runner.syncNow();
      await here.runner.syncNow();

      expect(held).toEqual(before);
      expect(here.store.state.get("transaction", TX)).toMatchObject({
        amount: 2_500,
      });
    },
    SLOW,
  );

  it(
    "Home is built once per sync that changes the records, never for a sync that changes nothing",
    async () => {
      const relay = new FakeRelay();
      const a = phone(TEST_DEVICE_ID, relay);
      const b = phone(OTHER_DEVICE_ID, relay);
      const entry = (deviceId: Id) => ({
        pocketId: TEST_POCKET_ID,
        deviceId,
        epoch: 1,
        dataKey: TEST_DATA_KEY,
      });
      await a.startWithKey(entry(TEST_DEVICE_ID));
      await b.startWithKey(entry(OTHER_DEVICE_ID));
      await a.sync()?.settled();
      await b.sync()?.settled();

      // A write here: one change (the write), then its push and the pull of
      // its own row back change nothing.
      const writeAt = a.getStateVersion();
      await ready(a).run(account("Compte courant"));
      const afterWrite = a.getStateVersion();
      expect(afterWrite).toBe(writeAt + 1);
      await a.sync()?.syncNow();
      await a.sync()?.settled();
      expect(a.getStateVersion()).toBe(afterWrite);

      // Nothing new on the relay: a sync (status idle → sending → idle) is no change.
      const idle = a.getStateVersion();
      const statusAt = a.getVersion();
      await a.sync()?.syncNow();
      expect(a.getVersion()).toBeGreaterThan(statusAt);
      expect(a.getStateVersion()).toBe(idle);

      // Another device's write arrives: one change.
      await ready(b).run(account("Livret A"));
      await b.sync()?.settled();
      await a.sync()?.syncNow();
      expect(a.getStateVersion()).toBe(idle + 1);
    },
    SLOW,
  );
});
