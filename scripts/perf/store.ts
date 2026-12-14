// perf:store (Phase 7, Tasks F1/F2): what 10 000 records cost to open, in
// Node with WebCrypto and the in-memory adapter (the phone's figures come
// from its bench, `pocket://dev/store-bench`): sealing them, the open that
// replays the journal (no snapshot), the snapshot's write, the open that
// reads it, and the snapshot's parts (AES-GCM, UTF-8, JSON).
// `packages/db/node_modules/.bin/tsx scripts/perf/store.ts [--n 10000] [--runs 5]`
import { hexToBytes } from "../../packages/shared/src/crypto/bytes";
import {
  deriveKeys,
  sealRecord,
  slotOf,
} from "../../packages/shared/src/crypto/envelope";
import { webCryptoProvider } from "../../packages/shared/src/crypto/provider";
import { CRYPTO_VECTORS } from "../../packages/shared/src/crypto/vectors";
import type { Id, IsoDate } from "../../packages/shared/src/domain/primitives";
import { exampleWorld } from "../../packages/shared/src/fixtures/example-world";
import { recordsFromWorld } from "../../packages/shared/src/fixtures/state-from-world";
import { snapshotAad } from "../../packages/shared/src/local/snapshot";
import { LocalStore } from "../../packages/shared/src/local/store";
import { MemoryAdapter } from "../../packages/shared/src/local/test-support";
import type {
  LocalRecord,
  SealedRow,
} from "../../packages/shared/src/local/types";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const N = Number(flag("n") ?? 10_000);
const RUNS = Number(flag("runs") ?? 5);

const POCKET = "01939a00-0000-7000-8000-00000000be01" as Id;
const DEVICE = "01939a00-0000-7000-8000-00000000be02" as Id;
const pad = (n: number, w: number) => n.toString(16).padStart(w, "0");
const benchId = (n: number) => `01939b00-0000-7000-8000-${pad(n, 12)}` as Id;
const provider = webCryptoProvider(globalThis.crypto);
const dataKey = hexToBytes(CRYPTO_VECTORS.dataKey);

const median = (xs: number[]) =>
  [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;

async function seeded(): Promise<{ adapter: MemoryAdapter; sealMs: number }> {
  const keys = await deriveKeys(provider, dataKey, 1);
  const world = recordsFromWorld(exampleWorld);
  const template = world.find((r) => r.kind === "transaction");
  if (!template || template.data === null) throw new Error("no row");
  const records: LocalRecord[] = [...world];
  for (let i = records.length; i < N; i++) {
    const id = benchId(i);
    records.push({
      ...template,
      id,
      data: {
        ...template.data,
        id,
        amount: 100 + (i % 9_000),
        description: `Achat ${i}`,
      },
    } as LocalRecord);
  }
  const t0 = performance.now();
  let ms = Date.parse("2026-12-13T09:00:00.000Z");
  const rows: SealedRow[] = [];
  for (const base of records) {
    const hlc = `${ms++}-0000-${DEVICE}`;
    const record = { ...base, hlc } as LocalRecord;
    const slot = await slotOf(provider, keys, record.kind, record.id);
    const blob = await sealRecord(
      provider,
      keys,
      { pocketId: POCKET, slot, hlc },
      record,
    );
    rows.push({ slot, epoch: 1, hlc, blob });
  }
  const sealMs = performance.now() - t0;
  const adapter = new MemoryAdapter();
  await adapter.commit({
    put: rows,
    meta: {
      pocketId: POCKET,
      deviceId: DEVICE,
      epoch: 1,
      lastHlc: `${ms}-0000-${DEVICE}`,
      clockOffsetMs: 0,
      lastPulledAt: null,
      tombstonesWipedOn: null,
    },
  });
  return { adapter, sealMs };
}

async function open(adapter: MemoryAdapter): Promise<[LocalStore, number]> {
  const keys = await deriveKeys(provider, dataKey, 1);
  const t0 = performance.now();
  const store = await LocalStore.open(adapter, provider, keys, {
    pocketId: POCKET,
    deviceId: DEVICE,
    wallMs: () => Date.now(),
    today: () => "2026-12-13" as IsoDate,
    newId: () => benchId(Math.floor(Math.random() * 0xffffffff)),
  });
  return [store, performance.now() - t0];
}

async function main() {
  const { adapter, sealMs } = await seeded();
  console.log(
    `node ${process.version}, ${N} records, ${RUNS} runs, ms (median)`,
  );
  console.log(`seal ${N} records | ${Math.round(sealMs)}`);

  const replay: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    adapter.snapshot = null;
    const [store, ms] = await open(adapter);
    replay.push(ms);
    store.close();
  }
  console.log(
    `open, journal replay (no snapshot) | ${median(replay).toFixed(1)}`,
  );

  const [writer] = await open(adapter);
  const w0 = performance.now();
  await writer.background();
  console.log(`snapshot write | ${(performance.now() - w0).toFixed(1)}`);
  writer.close();
  const snap = adapter.snapshot;
  if (!snap) throw new Error("no snapshot written");

  const withSnap: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    adapter.snapshot = snap;
    const [store, ms] = await open(adapter);
    withSnap.push(ms);
    store.close();
  }
  console.log(`open, snapshot read | ${median(withSnap).toFixed(1)}`);

  const keys = await deriveKeys(provider, dataKey, 1);
  const parts = {
    decrypt: [] as number[],
    utf8: [] as number[],
    json: [] as number[],
  };
  for (let i = 0; i < RUNS; i++) {
    let t = performance.now();
    const plain = await provider.aesGcmOpen(
      keys.record,
      snap.blob.subarray(0, 12),
      snapshotAad(POCKET, snap.epoch, snap.journalSeq, snap.recordVersions),
      snap.blob.subarray(12),
    );
    parts.decrypt.push(performance.now() - t);
    t = performance.now();
    const text = new TextDecoder("utf-8", { fatal: true }).decode(plain);
    parts.utf8.push(performance.now() - t);
    t = performance.now();
    JSON.parse(text);
    parts.json.push(performance.now() - t);
  }
  console.log(
    `snapshot ${Math.round(snap.blob.length / 1024)} kB: decrypt ${median(parts.decrypt).toFixed(1)} | utf8 ${median(parts.utf8).toFixed(1)} | json ${median(parts.json).toFixed(1)}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
