// seedEncrypted (e2e/world.ts, design §12): the example world sealed with the
// fixed test key, put in the relay; a browser store pulling it through the
// relay's own reader holds the golden figure.
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  base64urlToBytes,
  deriveKeys,
  homeBundle,
  type Id,
  type IsoDate,
  LocalStore,
  webCryptoProvider,
} from "@pocket/shared";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestAccount } from "@/server/auth/testing";
import { pullChanges } from "@/server/relay/relay";
import { E2E_DATA_KEY, seedEncrypted } from "../../e2e/world";
import { IndexedDbAdapter } from "./adapter";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.drop();
});

describe("seedEncrypted", () => {
  it("fills the relay with the example world; a store that pulls it reads 785,65 € left in décembre", async () => {
    const account = await createTestAccount(t.db, {
      device: { platform: "web", label: "Navigateur" },
    });
    const saved = process.env.DATABASE_URL;
    process.env.DATABASE_URL = t.url;
    let seeded: number;
    try {
      seeded = await seedEncrypted(account.pocketId);
    } finally {
      process.env.DATABASE_URL = saved;
    }

    const provider = webCryptoProvider(globalThis.crypto);
    const store = await LocalStore.open(
      new IndexedDbAdapter(account.pocketId, {
        indexedDB: new IDBFactory(),
        keyRange: IDBKeyRange,
      }),
      provider,
      await deriveKeys(provider, E2E_DATA_KEY, 1),
      {
        pocketId: account.pocketId,
        deviceId: account.deviceId as Id,
        wallMs: () => Date.parse("2026-12-10T10:00:00.000Z"),
        today: () => "2026-12-10" as IsoDate,
        newId: () => crypto.randomUUID() as Id,
      },
    );
    let pulled = 0;
    for (let after = 0; ; ) {
      const page = await pullChanges(t.db, account.pocketId, after);
      pulled += page.records.length;
      await store.applyPulled(
        page.records.map((r) => ({
          slot: base64urlToBytes(r.slot),
          epoch: r.epoch,
          hlc: r.hlc,
          blob: base64urlToBytes(r.blob),
        })),
        page.seq,
        { complete: !page.more },
      );
      after = page.seq;
      if (!page.more) break;
    }
    expect(pulled).toBe(seeded);
    expect(store.quarantineCount).toBe(0);
    const home = homeBundle(store.state, { today: "2026-12-10" as IsoDate });
    expect(home.kind === "month" && home.summary.figures.leftToSpend).toBe(
      78565,
    );
    store.close();
  });
});
