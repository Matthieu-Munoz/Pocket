// Test support for the local store's tests (never imported by app code):
// node:sqlite behind the part of expo-sqlite's API the adapter uses, with a
// way to make a write throw mid-transaction; the Node crypto provider and
// the vectors' fixed data key; and a relay that keeps the newest version per
// slot, as the server does (design §7.2).
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import {
  bytesToHex,
  type CryptoProvider,
  compareHlc,
  deriveKeys,
  hexToBytes,
  type Id,
  type LocalStore,
  type PocketKeys,
  type SealedRow,
  type StoreSeed,
  sealSeed,
  type WebCrypto,
  webCryptoProvider,
} from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import type { StoreDb } from "./sqlite-adapter";

export type TestDb = StoreDb & {
  raw: DatabaseSync;
  /** The next `runAsync` calls that throw, after `after` more succeed. */
  failRun(after: number): void;
};

/** node:sqlite as expo-sqlite's async API (one connection, as the app uses it). */
export function testDb(raw = new DatabaseSync(":memory:")): TestDb {
  let failAfter: number | null = null;
  const db: TestDb = {
    raw,
    failRun(after) {
      failAfter = after;
    },
    async execAsync(sql) {
      raw.exec(sql);
    },
    async runAsync(sql, ...params) {
      if (failAfter !== null) {
        if (failAfter === 0) {
          failAfter = null;
          throw new Error("disk: write failed");
        }
        failAfter--;
      }
      raw.prepare(sql).run(...(params as SQLInputValue[]));
    },
    async getAllAsync<T>(sql: string, ...params: unknown[]) {
      return raw.prepare(sql).all(...(params as SQLInputValue[])) as T[];
    },
    async withTransactionAsync(task) {
      raw.exec("BEGIN");
      try {
        await task();
        raw.exec("COMMIT");
      } catch (error) {
        raw.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return db;
}

export const provider: CryptoProvider = webCryptoProvider(
  globalThis.crypto as unknown as WebCrypto,
);
export const TEST_POCKET_ID = CRYPTO_VECTORS.pocketId as Id;
export const TEST_DEVICE_ID = "01939a00-0000-7000-8000-00000000a001" as Id;
export const OTHER_DEVICE_ID = "01939a00-0000-7000-8000-00000000b002" as Id;
export const TEST_DATA_KEY = hexToBytes(CRYPTO_VECTORS.dataKey);

export function testKeys(epoch = 1): Promise<PocketKeys> {
  return deriveKeys(provider, TEST_DATA_KEY, epoch);
}

/** What `store` hands to the key it moves to, its unsent records still unsent. */
export async function seedOf(
  store: LocalStore,
  entry: { pocketId: Id; dataKey: Uint8Array; epoch: number },
): Promise<StoreSeed> {
  const carried = await store.carried();
  return sealSeed(
    provider,
    await deriveKeys(provider, entry.dataKey, entry.epoch),
    entry.pocketId,
    carried,
    new Set(carried.unsent),
  );
}

/** A sealed-looking row (the adapter never opens one). */
export function row(n: number, hlcMs = 1_765_000_000_000 + n): SealedRow {
  const slot = new Uint8Array(16);
  slot[15] = n;
  slot[0] = 0xa0;
  return {
    slot,
    epoch: 1,
    hlc: `${hlcMs}-0000-${TEST_DEVICE_ID}`,
    blob: Uint8Array.from({ length: 40 + n }, (_, i) => (i * 7 + n) & 0xff),
  };
}

/** The relay's rule (design §7.2): the newest clock per slot, a `seq` per version kept. */
export class FakeRelay {
  seq = 0;
  slots = new Map<string, { seq: number; row: SealedRow }>();
  pushes: SealedRow[][] = [];
  pageSize = 500;

  push(rows: readonly SealedRow[]): {
    seq: number;
    superseded: { slot: Uint8Array; hlc: string }[];
  } {
    this.pushes.push([...rows]);
    const superseded: { slot: Uint8Array; hlc: string }[] = [];
    for (const r of rows) {
      const hex = bytesToHex(r.slot);
      const held = this.slots.get(hex);
      if (held && compareHlc(held.row.hlc, r.hlc) >= 0) {
        if (held.row.hlc !== r.hlc) {
          superseded.push({ slot: r.slot, hlc: held.row.hlc });
        }
        continue;
      }
      this.slots.set(hex, { seq: ++this.seq, row: r });
    }
    return { seq: this.seq, superseded };
  }

  pull(after: number): {
    records: SealedRow[];
    seq: number;
    more: boolean;
    head: number;
  } {
    const all = [...this.slots.values()]
      .filter((s) => s.seq > after)
      .sort((a, b) => a.seq - b.seq);
    const page = all.slice(0, this.pageSize);
    const more = all.length > page.length;
    return {
      records: page.map((s) => s.row),
      seq: more ? (page.at(-1)?.seq ?? after) : this.seq,
      more,
      head: this.seq,
    };
  }
}
