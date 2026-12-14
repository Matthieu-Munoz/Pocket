// Signed-in browsers for the E2E suite. The suite runs on a production build,
// where the dev sign-in (`POST auth/dev`) answers 404 and Google can't be
// reached, so a test's account and its web session are written straight into
// the file's database (world.ts sets DATABASE_URL), as a first sign-in leaves
// them: a user, their Pocket, its owner membership, and a 30-day web session
// whose token only the browser's `pocket_session` cookie holds.
import { createHash, randomBytes } from "node:crypto";
import type { BrowserContextOptions } from "@playwright/test";
import { createDb, schema } from "@pocket/db";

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
  options: {
    name?: string;
    email?: string;
    sessions?: number;
    device?: boolean;
  } = {},
): Promise<E2eAccount & { tokens: string[] }> {
  const db = createDb(databaseUrl());
  try {
    const email =
      options.email ?? `e2e-${randomBytes(4).toString("hex")}@pocket.test`;
    const [user] = await db
      .insert(schema.users)
      .values({ email, name: options.name ?? "Camille", pictureUrl: null })
      .returning({ id: schema.users.id });
    const [pocket] = await db
      .insert(schema.pockets)
      .values({})
      .returning({ id: schema.pockets.id });
    if (!user || !pocket) throw new Error("createE2eAccount: insert failed");
    await db
      .insert(schema.pocketMembers)
      .values({ pocketId: pocket.id, userId: user.id });
    const tokens: string[] = [];
    for (let i = 0; i < (options.sessions ?? 1); i++) {
      const token = randomBytes(32).toString("base64url");
      const now = new Date();
      let deviceId: (typeof user)["id"] | null = null;
      if (options.device !== false) {
        const [device] = await db
          .insert(schema.devices)
          .values({
            pocketId: pocket.id,
            userId: user.id,
            platform: "web",
            label: `Chrome ${i + 1}`,
            publicKey: randomBytes(32),
          })
          .returning({ id: schema.devices.id });
        deviceId = device?.id ?? null;
      }
      await db.insert(schema.sessions).values({
        userId: user.id,
        tokenHash: createHash("sha256").update(token).digest("hex"),
        client: "web",
        expiresAt: new Date(now.getTime() + 30 * DAY_MS),
        lastSeenAt: now,
        deviceId,
      });
      tokens.push(token);
    }
    return {
      userId: user.id,
      email,
      token: tokens[0] ?? "",
      tokens,
      pocketId: pocket.id,
    };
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
