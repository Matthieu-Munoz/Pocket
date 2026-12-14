// Signed-in browsers for the E2E suite. The suite runs on a production build,
// where the dev sign-in (`POST auth/dev`) answers 404 and Google can't be
// reached, so a test's account and its web session are written straight into
// the file's database (world.ts sets DATABASE_URL), as a first sign-in leaves
// them: a user, their Pocket, its owner membership, and a 30-day web session
// whose token only the browser's `pocket_session` cookie holds.
import { createHash, randomBytes } from "node:crypto";
import type { BrowserContextOptions } from "@playwright/test";
import { createDb, schema, sql } from "@pocket/db";

export type StorageState = Exclude<
  BrowserContextOptions["storageState"],
  string | undefined
>;

export type E2eAccount = {
  userId: string;
  email: string;
  /** The session cookie's value. */
  token: string;
  /** The account's Pocket (its browser's store and the relay's rows). */
  pocketId: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is unset: ask for `server` first");
  return url;
}

/**
 * A new account with `sessions` live web sessions (one by default). Each
 * session has registered its browser as a device of the Pocket (`POST
 * devices`, as keys-ux's pairing leaves it), so the browser's store opens
 * and syncs; `device: false` leaves them without one.
 */
export async function createE2eAccount(
  options: AccountOptions = {},
): Promise<E2eAccount & { tokens: string[] }> {
  const db = createDb(databaseUrl());
  try {
    return await db.transaction((tx) => insertAccount(tx, options));
  } finally {
    await db.$client.end();
  }
}

type AccountOptions = {
  name?: string;
  email?: string;
  sessions?: number;
  device?: boolean;
};

type Tx = Parameters<
  Parameters<ReturnType<typeof createDb>["transaction"]>[0]
>[0];

async function insertAccount(
  tx: Tx,
  options: AccountOptions,
): Promise<E2eAccount & { tokens: string[] }> {
  const email =
    options.email ?? `e2e-${randomBytes(4).toString("hex")}@pocket.test`;
  const [user] = await tx
    .insert(schema.users)
    .values({ email, name: options.name ?? "Camille", pictureUrl: null })
    .returning({ id: schema.users.id });
  const [pocket] = await tx
    .insert(schema.pockets)
    .values({})
    .returning({ id: schema.pockets.id });
  if (!user || !pocket) throw new Error("createE2eAccount: insert failed");
  await tx
    .insert(schema.pocketMembers)
    .values({ pocketId: pocket.id, userId: user.id });
  const tokens: string[] = [];
  for (let i = 0; i < (options.sessions ?? 1); i++) {
    tokens.push(
      await insertSession(tx, {
        userId: user.id,
        pocketId: pocket.id,
        label: `Chrome ${i + 1}`,
        device: options.device !== false,
      }),
    );
  }
  return {
    userId: user.id,
    email,
    token: tokens[0] ?? "",
    tokens,
    pocketId: pocket.id,
  };
}

/** A 30-day web session, its browser registered as a device unless `device: false`. */
async function insertSession(
  tx: Tx,
  at: { userId: string; pocketId: string; label: string; device: boolean },
): Promise<string> {
  let deviceId: string | null = null;
  if (at.device) {
    const [device] = await tx
      .insert(schema.devices)
      .values({
        pocketId: at.pocketId as never,
        userId: at.userId as never,
        platform: "web",
        label: at.label,
        publicKey: randomBytes(32),
      })
      .returning({ id: schema.devices.id });
    deviceId = device?.id ?? null;
  }
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  await tx.insert(schema.sessions).values({
    userId: at.userId as never,
    tokenHash: createHash("sha256").update(token).digest("hex"),
    client: "web",
    expiresAt: new Date(now.getTime() + 30 * DAY_MS),
    lastSeenAt: now,
    deviceId: deviceId as never,
  });
  return token;
}

/**
 * The world's account (the `plan` and `on-plan` projects, `pocket:
 * "world"`): one Pocket per database, made by the first test that asks
 * (plan.spec.ts, on the empty world) and carried by the `plan` world's copies
 * to every on-plan spec, relay rows included. Each test gets its own web
 * session and device on it, as another browser of the same person.
 * `created`: this call made it (the caller seeds its relay).
 */
export const WORLD_EMAIL = "world@pocket.test";

export async function worldAccount(): Promise<
  E2eAccount & { created: boolean }
> {
  const db = createDb(databaseUrl());
  try {
    // One transaction under a lock keyed by the world's email: two workers
    // asking at once can't both miss it and make two Pockets.
    return await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${WORLD_EMAIL}))`,
      );
      const rows = await tx.execute<{ userId: string; pocketId: string }>(
        sql`select u.id as "userId", m.pocket_id as "pocketId"
              from users u join pocket_members m on m.user_id = u.id
             where u.email = ${WORLD_EMAIL}`,
      );
      const found = [...rows][0];
      if (!found) {
        const made = await insertAccount(tx, { email: WORLD_EMAIL });
        return { ...made, created: true };
      }
      const token = await insertSession(tx, {
        ...found,
        label: "Chrome",
        device: true,
      });
      return { ...found, email: WORLD_EMAIL, token, created: false };
    });
  } finally {
    await db.$client.end();
  }
}

/** The browser state of a session: its `pocket_session` cookie on the server's host. */
export function sessionState(baseURL: string, token: string): StorageState {
  const { hostname } = new URL(baseURL);
  return {
    cookies: [
      {
        name: "pocket_session",
        value: token,
        domain: hostname,
        path: "/",
        expires: -1,
        httpOnly: true,
        secure: false,
        sameSite: "Lax",
      },
    ],
    origins: [],
  };
}

/** A fresh account's signed-in browser state. */
export async function signedInState(baseURL: string): Promise<StorageState> {
  const { token } = await createE2eAccount();
  return sessionState(baseURL, token);
}

/** A browser with no session: the signed-out state. */
export const SIGNED_OUT: StorageState = { cookies: [], origins: [] };
