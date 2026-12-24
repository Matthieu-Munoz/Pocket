// For integration tests (never imported by app code): a user with their
// Pocket, its owner membership, optionally a device, and a live session, as a
// first sign-in then `POST devices` leave them. Until the auth-server lane's
// `signIn` exists, this is how tests get a viewer.
import { randomBytes } from "node:crypto";
import { type Db, schema, sql } from "@pocket/db";
import type { DevicePlatform, Id, SessionClient } from "@pocket/shared";
import { createSession, hashToken } from "./sessions";

export type TestAccountOptions = {
  email?: string;
  client?: SessionClient;
  /** Also register a device (with a random X25519-sized public key). */
  device?: { platform: DevicePlatform; label: string };
  /** Create a session (default true). Without one, `token` is "". */
  session?: boolean;
  /** Tie the session to the device (default true, when there is one). */
  bindSession?: boolean;
  now?: Date;
};

export type TestAccount = {
  userId: Id;
  email: string;
  pocketId: Id;
  deviceId: Id | null;
  token: string;
  /** The session's id; null without one. */
  sessionId: Id | null;
  /** `Authorization: Bearer <token>`, as the phone sends it. */
  bearer: { Authorization: string };
  /** `Cookie: pocket_session=<token>`, as the web sends it. */
  cookie: { Cookie: string };
};

export async function createTestAccount(
  db: Db,
  options: TestAccountOptions = {},
): Promise<TestAccount> {
  const now = options.now ?? new Date();
  const email =
    options.email ?? `owner-${randomBytes(4).toString("hex")}@example.fr`;
  const [user] = await db
    .insert(schema.users)
    .values({ email, name: email.split("@")[0] ?? email, pictureUrl: null })
    .returning({ id: schema.users.id });
  const [pocket] = await db
    .insert(schema.pockets)
    .values({})
    .returning({ id: schema.pockets.id });
  if (!user || !pocket) throw new Error("createTestAccount: insert failed");
  await db
    .insert(schema.pocketMembers)
    .values({ pocketId: pocket.id, userId: user.id });

  let deviceId: Id | null = null;
  if (options.device) {
    const [device] = await db
      .insert(schema.devices)
      .values({
        pocketId: pocket.id,
        userId: user.id,
        platform: options.device.platform,
        label: options.device.label,
        publicKey: new Uint8Array(randomBytes(32)),
      })
      .returning({ id: schema.devices.id });
    deviceId = device?.id ?? null;
  }

  let token = "";
  if (options.session !== false) {
    const bind = options.bindSession !== false ? deviceId : null;
    ({ token } = await createSession(
      db,
      user.id,
      options.client ?? "web",
      now,
      bind,
    ));
  }
  const [session] = token
    ? await db
        .select({ id: schema.sessions.id })
        .from(schema.sessions)
        .where(sql`${schema.sessions.tokenHash} = ${hashToken(token)}`)
    : [];
  return {
    userId: user.id,
    email,
    pocketId: pocket.id,
    deviceId,
    token,
    sessionId: session?.id ?? null,
    bearer: { Authorization: `Bearer ${token}` },
    cookie: { Cookie: `pocket_session=${token}` },
  };
}
