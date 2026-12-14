// The months' specs on the browser's local store (local-first plan, Task
// WM1; design §12). Each spec file's account is made once, on its own
// server and database: a user and their Pocket (session.ts), a web device
// tied to the session (as the first run's `POST devices` leaves it), and the
// example world sealed with the fixed test key into the relay for that
// Pocket. Every test's browser then holds the key as _Se souvenir de ce
// navigateur_ leaves it (the production build the suite runs refuses
// POCKET_DEV_KEY), so the pages open the store and pull the world.
//
//   import { expect, test } from "./store-world";
//   test.use({ storeWorld: worldWithout(...) });   // optional
//
// A write reaches the relay before the test ends only if the test waits for
// it (`synced`): the next test's browser starts empty and pulls.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createDb, schema, sql } from "@pocket/db";
import {
  type CommandInput,
  type CommandType,
  deriveKeys,
  type Id,
  type IsoDate,
  type LocalRecord,
  type LocalState,
  openRecord,
  parseRecord,
  RECORD_VERSION,
  type ResultOf,
  runCommand,
  sealRecord,
  slotOf,
  webCryptoProvider,
} from "@pocket/shared";
import {
  type ExampleWorld,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { stateFromRecords } from "@pocket/shared/fixtures/state-from-world";
import { sealedWorld } from "../src/local/seed";
import { test as base } from "./fixtures";
import { createE2eAccount, type StorageState, sessionState } from "./session";
import { E2E_DATA_KEY } from "./world";

export {
  expect,
  expectAccessible,
  expectNoSidewaysScroll,
  shotsDir,
  skipShots,
} from "./fixtures";

export type StoreAccount = {
  userId: Id;
  pocketId: Id;
  deviceId: Id;
  /** The session cookie's value. */
  token: string;
};

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is unset: ask for `server` first");
  return url;
}

/**
 * A fresh account whose web session has a device, with `world` sealed into
 * the relay for its Pocket (at the key's epoch, 1).
 */
export async function createStoreAccount(
  world: ExampleWorld = exampleWorld,
): Promise<StoreAccount> {
  const { userId, token } = await createE2eAccount();
  const db = createDb(databaseUrl());
  try {
    const [member] = await db
      .select({ pocketId: schema.pocketMembers.pocketId })
      .from(schema.pocketMembers)
      .where(sql`${schema.pocketMembers.userId} = ${userId}`);
    if (!member) throw new Error("createStoreAccount: no Pocket");
    const pocketId = member.pocketId as Id;
    const [device] = await db
      .insert(schema.devices)
      .values({
        pocketId,
        userId: userId as Id,
        platform: "web",
        label: "Chrome (E2E)",
        publicKey: new Uint8Array(randomBytes(32)),
      })
      .returning({ id: schema.devices.id });
    if (!device) throw new Error("createStoreAccount: no device");
    await db
      .update(schema.sessions)
      .set({ deviceId: device.id })
      .where(
        sql`${schema.sessions.tokenHash} = ${createHash("sha256").update(token).digest("hex")}`,
      );
    const provider = webCryptoProvider(globalThis.crypto);
    const keys = await deriveKeys(provider, E2E_DATA_KEY, 1);
    const rows = await sealedWorld(provider, keys, pocketId, world);
    await db.transaction(async (tx) => {
      let seq = 0;
      for (const row of rows) {
        await tx.insert(schema.syncRecords).values({
          pocketId,
          slot: row.slot,
          epoch: row.epoch,
          hlc: row.hlc,
          deviceId: null,
          seq: ++seq,
          blob: row.blob,
          size: row.blob.length,
        });
      }
      await tx
        .update(schema.pockets)
        .set({ lastSeq: seq })
        .where(sql`${schema.pockets.id} = ${pocketId}`);
    });
    return { userId: userId as Id, pocketId, deviceId: device.id as Id, token };
  } finally {
    await db.$client.end();
  }
}

/**
 * Puts the fixed test key in this browser's key store as `KeyStore.keep`
 * does with _Se souvenir de ce navigateur_ (src/local/key.ts): the data key
 * sealed by a non-extractable AES-GCM key generated in the page. The page
 * must be on the app's origin, on a page that doesn't open the store.
 */
export async function rememberTestKey(page: Page, pocketId: Id) {
  await page.evaluate(
    async ({ pocketId, key }) => {
      const wrappingKey = await crypto.subtle.generateKey(
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
      const nonce = crypto.getRandomValues(new Uint8Array(12));
      const sealed = new Uint8Array(
        await crypto.subtle.encrypt(
          {
            name: "AES-GCM",
            iv: nonce,
            additionalData: new TextEncoder().encode(
              `pocket/web-key/v1|${pocketId}|1`,
            ),
          },
          wrappingKey,
          new Uint8Array(key),
        ),
      );
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("pocket-keys", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("keys");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(["keys"], "readwrite");
          tx.objectStore("keys").put(
            { epoch: 1, wrappingKey, nonce, sealed },
            pocketId,
          );
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    },
    { pocketId, key: [...E2E_DATA_KEY] },
  );
}

/**
 * What the relay holds for the Pocket, opened with the fixed test key: the
 * records as a device would merge them (the spec's view of "the database").
 */
export async function relayState(pocketId: Id): Promise<LocalState> {
  const db = createDb(databaseUrl());
  try {
    const rows = await db
      .select({
        slot: schema.syncRecords.slot,
        hlc: schema.syncRecords.hlc,
        blob: schema.syncRecords.blob,
      })
      .from(schema.syncRecords)
      .where(sql`${schema.syncRecords.pocketId} = ${pocketId}`);
    const provider = webCryptoProvider(globalThis.crypto);
    const keys = await deriveKeys(provider, E2E_DATA_KEY, 1);
    const records: LocalRecord[] = [];
    for (const row of rows) {
      records.push(
        (await openRecord(
          provider,
          keys,
          { pocketId, slot: row.slot, hlc: row.hlc },
          row.blob,
        )) as LocalRecord,
      );
    }
    return stateFromRecords(records);
  } finally {
    await db.$client.end();
  }
}

/**
 * Another device's write: `command` run on what the relay holds, its
 * records sealed with the test key and put on the relay (as that device's
 * push would), for this browser's next pull. Automatic entries are left to
 * the browser.
 */
export async function runOnRelay<T extends CommandType>(
  pocketId: Id,
  command: Extract<CommandInput, { type: T }>,
  today: IsoDate,
): Promise<ResultOf<T>> {
  const state = await relayState(pocketId);
  const deviceId = randomUUID() as Id;
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const outcome = runCommand(state, command, {
    today,
    now: now as never,
    deviceId,
    newId: () => randomUUID() as Id,
  });
  if ("error" in outcome)
    throw new Error(`runOnRelay: ${outcome.error} ${outcome.message}`);
  const provider = webCryptoProvider(globalThis.crypto);
  const keys = await deriveKeys(provider, E2E_DATA_KEY, 1);
  const rows: { slot: Uint8Array; hlc: string; blob: Uint8Array }[] = [];
  let counter = 0;
  for (const w of outcome.writes) {
    if (w.zeroClock) continue;
    const hlc = `${String(nowMs).padStart(13, "0")}-${(counter++).toString(16).padStart(4, "0")}-${deviceId}`;
    const parsed = parseRecord({
      kind: w.kind,
      id: w.id,
      v: RECORD_VERSION[w.kind],
      hlc,
      deletedAt: w.data === null ? now : (w.deletedAt ?? null),
      data: w.data,
    });
    if (!parsed.ok) throw new Error(`runOnRelay: bad ${w.kind} record`);
    const slot = await slotOf(provider, keys, w.kind, w.id);
    const blob = await sealRecord(
      provider,
      keys,
      { pocketId, slot, hlc },
      parsed.record,
    );
    rows.push({ slot, hlc, blob });
  }
  const db = createDb(databaseUrl());
  try {
    await db.transaction(async (tx) => {
      const [pocket] = await tx
        .update(schema.pockets)
        .set({ lastSeq: sql`${schema.pockets.lastSeq} + ${rows.length}` })
        .where(sql`${schema.pockets.id} = ${pocketId}`)
        .returning({ lastSeq: schema.pockets.lastSeq });
      let seq = (pocket?.lastSeq ?? 0) - rows.length;
      for (const row of rows) {
        await tx
          .delete(schema.syncRecords)
          .where(
            sql`${schema.syncRecords.pocketId} = ${pocketId} and ${schema.syncRecords.slot} = ${row.slot}`,
          );
        await tx.insert(schema.syncRecords).values({
          pocketId,
          slot: row.slot,
          epoch: 1,
          hlc: row.hlc,
          deviceId: null,
          seq: ++seq,
          blob: row.blob,
          size: row.blob.length,
        });
      }
    });
  } finally {
    await db.$client.end();
  }
  return outcome.result as ResultOf<T>;
}

/**
 * Waits until a complete sync ended at or after `since` (epoch ms; by
 * default any): take `Date.now()` before a write to know it reached the
 * relay, since every write asks for a sync.
 */
export async function synced(
  page: Page,
  since = 0,
  timeout = 15_000,
): Promise<void> {
  await page.waitForFunction(
    (since) => {
      const el = document.querySelector("[data-local-store]");
      const at = el?.getAttribute("data-local-synced-at");
      return (
        el?.getAttribute("data-local-sync") === "idle" &&
        Boolean(at) &&
        Date.parse(at ?? "") >= since
      );
    },
    since,
    { timeout },
  );
}

// One account per spec file (its server): serial tests share it, so a
// write a test synced is in the next test's pull.
const accounts = new Map<string, Promise<StoreAccount>>();

export const test = base.extend<{
  storeWorld: ExampleWorld;
  store: StoreAccount;
}>({
  storeWorld: [exampleWorld, { option: true }],
  store: async ({ server, storeWorld }, use) => {
    let account = accounts.get(server.url);
    if (!account) {
      account = createStoreAccount(storeWorld);
      accounts.set(server.url, account);
    }
    await use(await account);
  },
  storageState: async ({ server, store }, use) => {
    await use(sessionState(server.url, store.token) satisfies StorageState);
  },
  page: async ({ page, store }, use) => {
    // A public page: on the app's origin, no store opened yet.
    await page.goto("/confidentialite");
    await rememberTestKey(page, store.pocketId);
    await use(page);
  },
});
