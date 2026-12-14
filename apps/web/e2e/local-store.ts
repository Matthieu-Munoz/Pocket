// The browser's local store in the E2E suite (local-first plan, wave LC).
//
// Every test of a spec file signs in to one Pocket, the world's: the world
// user's, with a fixed id, made by the file's first test (and, in the
// `seeded` world, filled with the example world through the relay:
// `seedEncrypted`). Each test is a new browser, so each gets its own device
// and session, and its store pulls the Pocket from the relay. What a test
// writes reaches the relay before its browser closes (`waitForPush`), so the
// next test, or the world `plan.spec.ts` saves, has it.
//
// The key: the production build refuses POCKET_DEV_KEY, so the test key is
// put in the browser as a remembered key (`rememberKey`, the layout of
// src/local/key.ts: wrapped by a non-extractable AES-GCM key in IndexedDB),
// as _Se souvenir de ce navigateur_ leaves it.
import { createHash, randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { createDb, schema, sql } from "@pocket/db";
import type { Id } from "@pocket/shared";
import { E2E_DATA_KEY } from "./world";

/** The world's Pocket: every test of a file signs in to it. */
export const E2E_POCKET_ID = "01939a00-0000-7000-8000-00000000e2e0" as Id;
const WORLD_EMAIL = "e2e-world@pocket.test";
const DAY_MS = 24 * 60 * 60 * 1000;

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is unset: ask for `server` first");
  return url;
}

/**
 * A new web session of the world's user on a new device of the world's
 * Pocket, both made first when the file's database has none yet
 * (`created`). Returns the session cookie's value.
 */
export async function createWorldSession(): Promise<{
  token: string;
  pocketId: string;
  created: boolean;
}> {
  const db = createDb(databaseUrl());
  try {
    return await db.transaction(async (tx) => {
      // One file's tests run one at a time, but a file's first tests may
      // race in a retry: the lock makes "make it once" hold.
      await tx.execute(sql`select pg_advisory_xact_lock(4242)`);
      const [pocket] = await tx
        .select({ id: schema.pockets.id })
        .from(schema.pockets)
        .where(sql`${schema.pockets.id} = ${E2E_POCKET_ID}`);
      let userId: Id;
      if (pocket) {
        const [member] = await tx
          .select({ userId: schema.pocketMembers.userId })
          .from(schema.pocketMembers)
          .where(sql`${schema.pocketMembers.pocketId} = ${E2E_POCKET_ID}`);
        if (!member) throw new Error("the world's Pocket has no member");
        userId = member.userId;
      } else {
        await tx.insert(schema.pockets).values({ id: E2E_POCKET_ID });
        const [user] = await tx
          .insert(schema.users)
          .values({ email: WORLD_EMAIL, name: "Camille", pictureUrl: null })
          .returning({ id: schema.users.id });
        if (!user) throw new Error("createWorldSession: insert failed");
        userId = user.id;
        await tx
          .insert(schema.pocketMembers)
          .values({ pocketId: E2E_POCKET_ID, userId });
      }
      const [device] = await tx
        .insert(schema.devices)
        .values({
          pocketId: E2E_POCKET_ID,
          userId,
          platform: "web",
          label: "Chrome (E2E)",
          publicKey: randomBytes(32),
        })
        .returning({ id: schema.devices.id });
      if (!device) throw new Error("createWorldSession: no device");
      const token = randomBytes(32).toString("base64url");
      const now = new Date();
      await tx.insert(schema.sessions).values({
        userId,
        tokenHash: createHash("sha256").update(token).digest("hex"),
        client: "web",
        deviceId: device.id,
        expiresAt: new Date(now.getTime() + 30 * DAY_MS),
        lastSeenAt: now,
      });
      return { token, pocketId: E2E_POCKET_ID, created: !pocket };
    });
  } finally {
    await db.$client.end();
  }
}

/**
 * Puts the test key in the page's origin as a remembered key of `pocketId`
 * (epoch 1), before the app opens its store. The page must be on the app's
 * origin.
 */
export async function rememberKey(
  page: Page,
  pocketId: string = E2E_POCKET_ID,
  key: Uint8Array = E2E_DATA_KEY,
): Promise<void> {
  await page.evaluate(
    async ({ pocketId, key }) => {
      const epoch = 1;
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open("pocket-keys", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("keys");
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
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
              `pocket/web-key/v1|${pocketId}|${epoch}`,
            ),
          },
          wrappingKey,
          new Uint8Array(key),
        ),
      );
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(["keys"], "readwrite");
        tx.objectStore("keys").put(
          { epoch, wrappingKey, nonce, sealed },
          pocketId,
        );
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    { pocketId, key: [...key] },
  );
}

/** How many changes the page's store still has to send (0 when it has no store). */
export function unsent(
  page: Page,
  pocketId: string = E2E_POCKET_ID,
): Promise<number> {
  return page.evaluate(async (pocketId) => {
    const name = `pocket-store-${pocketId}`;
    const known = await indexedDB.databases();
    if (!known.some((d) => d.name === name)) return 0;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(name);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      if (!db.objectStoreNames.contains("outbox")) return 0;
      return await new Promise<number>((resolve, reject) => {
        const count = db
          .transaction(["outbox"], "readonly")
          .objectStore("outbox")
          .count();
        count.onsuccess = () => resolve(count.result);
        count.onerror = () => reject(count.error);
      });
    } finally {
      db.close();
    }
  }, pocketId);
}

/** Waits until the page's store has sent every change to the relay. */
export async function waitForPush(page: Page, timeout = 15_000): Promise<void> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const left = await unsent(page).catch(() => 0);
    if (left === 0) return;
    if (Date.now() > deadline) {
      throw new Error(`the store still has ${left} changes to send`);
    }
    await page.waitForTimeout(100);
  }
}
