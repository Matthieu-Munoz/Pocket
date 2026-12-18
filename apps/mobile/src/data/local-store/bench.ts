// The emulator bench for the local store (local-first Task MS2, Step 2),
// run by the dev route `pocket://dev/store-bench` on its own databases and
// key, never the app's: cold start with 10 000 records (with and without the
// snapshot, `POCKET_COLD {ms}`), writes of every kind offline, and a sync
// with the relay killed mid-push then resumed. Nothing here runs in a
// release build without `EXPO_PUBLIC_POCKET_BENCH=1` (the route checks).
import {
  type CommandInput,
  type CryptoProvider,
  deriveKeys,
  exportDataFrom,
  type Id,
  type IsoDate,
  idFor,
  type LocalRecord,
  LocalStore,
  type SealedRow,
  sealRecord,
  slotOf,
  snapshotAad,
} from "@pocket/shared";
import {
  exampleIds,
  exampleNovembreTransactions,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import {
  recordsFromWorld,
  stateFromWorld,
} from "@pocket/shared/fixtures/state-from-world";
import type { KeyStore } from "./key-store";
import { openLocal } from "./open-local";
import type { SqliteAdapter } from "./sqlite-adapter";

/** The bench's own Pocket and device (the cold-start store only; the relay run registers its own). */
export const BENCH_POCKET_ID = "01939a00-0000-7000-8000-00000000be01" as Id;
export const BENCH_DEVICE_ID = "01939a00-0000-7000-8000-00000000be02" as Id;

const pad = (n: number, width: number) => n.toString(16).padStart(width, "0");
const benchId = (n: number) => `01939b00-0000-7000-8000-${pad(n, 12)}` as Id;

/**
 * Writes the example world plus enough transactions to reach `count`
 * records into an empty journal, sealed as the store seals them, in commits
 * of 500. No snapshot: the next open builds one.
 */
export async function seedBench(
  adapter: SqliteAdapter,
  provider: CryptoProvider,
  dataKey: Uint8Array,
  count: number,
  startMs = Date.parse("2026-12-13T09:00:00.000Z"),
): Promise<number> {
  const keys = await deriveKeys(provider, dataKey, 1);
  const world = recordsFromWorld(exampleWorld);
  const template = world.find((r) => r.kind === "transaction");
  if (!template || template.data === null) throw new Error("bench: no row");
  const records: LocalRecord[] = [...world];
  for (let i = records.length; i < count; i++) {
    const id = benchId(i);
    const data = {
      ...template.data,
      id,
      amount: 100 + (i % 9_000),
      description: `Achat ${i}`,
    };
    records.push({ ...template, id, data } as LocalRecord);
  }
  let ms = startMs;
  const rows: SealedRow[] = [];
  let written = 0;
  for (const base of records) {
    const hlc = `${ms++}-0000-${BENCH_DEVICE_ID}`;
    const record = { ...base, hlc } as LocalRecord;
    const slot = await slotOf(provider, keys, record.kind, record.id);
    const blob = await sealRecord(
      provider,
      keys,
      { pocketId: BENCH_POCKET_ID, slot, hlc },
      record,
    );
    rows.push({ slot, epoch: 1, hlc, blob });
    if (rows.length === 500) {
      await adapter.commit({ put: rows.splice(0) });
      written += 500;
    }
  }
  const last = `${ms}-0000-${BENCH_DEVICE_ID}`;
  await adapter.commit({
    put: rows,
    meta: {
      pocketId: BENCH_POCKET_ID,
      deviceId: BENCH_DEVICE_ID,
      epoch: 1,
      lastHlc: last,
      clockOffsetMs: 0,
      lastPulledAt: null,
      tombstonesWipedOn: null,
    },
  });
  return written + rows.length;
}

/** Opens the bench store as the app does at launch; ms from adapter open to state ready. */
export async function openBench(
  adapter: SqliteAdapter,
  provider: CryptoProvider,
  dataKey: Uint8Array,
  perfNow: () => number,
): Promise<{ store: LocalStore; ms: number; records: number }> {
  const keys = await deriveKeys(provider, dataKey, 1);
  const started = perfNow();
  const store = await LocalStore.open(adapter, provider, keys, {
    pocketId: BENCH_POCKET_ID,
    deviceId: BENCH_DEVICE_ID,
    wallMs: () => Date.now(),
    today: () => "2026-12-13" as IsoDate,
    newId: () => benchId(Math.floor(Math.random() * 0xffffffff)),
  });
  const ms = Math.round(perfNow() - started);
  return { store, ms, records: store.state.all("transaction").length };
}

/**
 * A launch as the app's (`POCKET_COLD`): from before the database opens
 * (the key read meanwhile), through the meta, the derived keys and the
 * store's load.
 * The key is the bench's own SecureStore item, never the app's.
 */
export async function launchBench(
  openAdapter: () => Promise<SqliteAdapter>,
  keys: KeyStore,
  provider: CryptoProvider,
  perfNow: () => number,
): Promise<{ store: LocalStore; ms: number; records: number }> {
  const startedAt = perfNow();
  const keyRead = keys.read();
  keyRead.catch(() => {});
  const adapter = await openAdapter();
  const opened = await openLocal({
    adapter,
    keys,
    keyRead,
    provider,
    wallMs: () => Date.now(),
    today: () => "2026-12-13" as IsoDate,
    newId: () => benchId(Math.floor(Math.random() * 0xffffffff)),
    perfNow,
    startedAt,
  });
  if (opened.status !== "ready") throw new Error(`bench: ${opened.status}`);
  return {
    store: opened.store,
    ms: opened.coldMs,
    records: opened.store.state.all("transaction").length,
  };
}

/**
 * Where a cold start's time goes, step by step by hand on a store the
 * launch hasn't touched: the key's read, the meta, the derived keys, the
 * adapter's reads, AES-GCM, UTF-8 decoding (strict, then loose, for
 * comparison), JSON, then the store's whole open again (warm).
 */
export async function profileBench(
  adapter: SqliteAdapter,
  keyStore: KeyStore,
  provider: CryptoProvider,
  perfNow: () => number,
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  let t = perfNow();
  const lap = (name: string) => {
    const now = perfNow();
    out[name] = Math.round(now - t);
    t = now;
  };
  const entry = await keyStore.read();
  lap("key");
  if (!entry) throw new Error("bench: no key");
  await adapter.readMeta();
  lap("meta");
  const keys = await deriveKeys(provider, entry.dataKey, entry.epoch);
  lap("derive");
  const stored = await adapter.open();
  lap("read");
  const snap = stored.snapshot;
  if (!snap) return { ...out, snapshot: 0 };
  out.bytes = snap.blob.length;
  const plain = await provider.aesGcmOpen(
    keys.record,
    snap.blob.subarray(0, 12),
    snapshotAad(
      BENCH_POCKET_ID,
      snap.epoch,
      snap.journalSeq,
      snap.recordVersions,
    ),
    snap.blob.subarray(12),
  );
  lap("decrypt");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(plain);
  lap("utf8");
  new TextDecoder("utf-8").decode(plain);
  lap("utf8Loose");
  const records = JSON.parse(text) as unknown[];
  lap("json");
  out.records = records.length;
  const opened = await openBench(adapter, provider, entry.dataKey, perfNow);
  opened.store.close();
  out.storeOpen = opened.ms;
  return out;
}

/**
 * The example world as one `legacy.import` (every record kind), the first
 * write offline: with novembre's transactions, as the web seed has them
 * (`packages/db/src/seed.ts`), so a reopened novembre reads 126,40 €.
 */
export function worldImport(
  base: typeof exampleWorld = exampleWorld,
): CommandInput {
  const world = {
    ...base,
    transactions: [...base.transactions, ...exampleNovembreTransactions],
  };
  return {
    type: "legacy.import",
    body: exportDataFrom(stateFromWorld(world), {
      exportedAt: "2026-12-13T09:00:00.000Z",
    }),
  } as CommandInput;
}

const X = exampleIds;

/**
 * One write of each kind a screen makes, over the imported world (today
 * 2026-12-13): an expense, its edit, a delete and its restore, an account
 * and a pot edited, a group, a month override, the check-in, a tag.
 */
export function benchWrites(newId: () => Id): CommandInput[] {
  const tx = newId();
  const gone = newId();
  const expense = (id: Id, amount: number, name: string) =>
    ({
      type: "transaction.upsert",
      id,
      body: {
        type: "expense",
        amount,
        date: "2026-12-13",
        accountId: X.accounts.compteCourant,
        lineId: X.lines.courses,
        description: name,
        tags: [],
      },
    }) as CommandInput;
  return [
    expense(tx, 2_350, "Marché"),
    expense(tx, 2_450, "Marché du dimanche"),
    expense(gone, 999, "Erreur"),
    { type: "transaction.delete", id: gone } as CommandInput,
    { type: "transaction.restore", id: gone } as CommandInput,
    { type: "transaction.delete", id: gone } as CommandInput,
    {
      type: "account.patch",
      id: X.accounts.livretA,
      body: { name: "Livret A (bench)" },
    } as CommandInput,
    {
      type: "group.create",
      body: {
        name: "Bench", // An icon the world's groups already use (the glyph subset has it).
        icon: exampleWorld.groups[0]?.icon ?? "",
        color: "menthe",
        sortOrder: 99,
      },
    } as CommandInput,
    {
      type: "lineOverride.put",
      lineId: X.lines.courses,
      month: "2027-01",
      body: { amount: 45_000 },
    } as CommandInput,
    { type: "checkIn.done", body: { week: "2026-12-13" } } as CommandInput,
    {
      type: "pot.patch",
      id: Object.values(X.pots)[0] as Id,
      body: { name: "Voyage (bench)" },
    } as CommandInput,
  ];
}

/** The natural-key id the bench's check-in lands on (a check on the relay copy). */
export const benchCheckInId = (week: IsoDate): Id => idFor("checkIn", [week]);
