// Signing in (accounts design § Signing in, minus tenancy; local-first design
// §5.4, §16.18). Google's ID token and the dev sign-in both end here: a
// known identity signs in (and cancels a pending deletion); a new one makes
// a user, their identity, their Pocket and the owner membership in one
// transaction, only for an address the console approved and under its cap
// (`admin.policy`, docs/admin); until that policy has its row, for an email
// in `POCKET_SIGNUP_ALLOWLIST` and under `POCKET_MAX_USERS`. A refusal stores nothing (the route records the attempt).
import { type Db, schema, sql } from "@pocket/db";
import type { Id, IdentityProvider, SessionClient, User } from "@pocket/shared";
import { createSession } from "./sessions";

const { users, identities, pockets, pocketMembers } = schema;

export type IdentityInput = {
  provider: IdentityProvider;
  /** Google's `sub`; `dev:<email>` for the dev sign-in. */
  subject: string;
  email: string;
  name: string;
  pictureUrl: string | null;
};

export type SignInPolicy = {
  /** The emails a first sign-in may create a user for, lower case. */
  allowlist: readonly string[];
  /** No new user once there are this many (pending deletions included). */
  maxUsers: number;
};

export type SignInRefusal = "full" | "not_allowed" | "account_closed";

export type SignInResult =
  | {
      ok: true;
      token: string;
      expiresAt: Date;
      user: User;
      deletionCancelled: boolean;
    }
  | { ok: false; reason: SignInRefusal };

/** Serializes every sign-in of one identity (two devices' first sign-in at once). */
const identityLock = (identity: IdentityInput) =>
  sql`select pg_advisory_xact_lock(hashtextextended(${`pocket/identity|${identity.provider}|${identity.subject}`}, 0))`;
/** Serializes user creation, so the cap holds under a burst. */
const signUpLock = sql`select pg_advisory_xact_lock(hashtextextended('pocket/sign-up', 0))`;

/**
 * Signs `identity` in and opens a session for `client`. The dev identity
 * skips the allowlist: its route is refused in production, and E2E and the
 * lanes sign in as any address.
 */
export async function signIn(
  db: Db,
  identity: IdentityInput,
  client: SessionClient,
  policy: SignInPolicy,
  now: Date = new Date(),
): Promise<SignInResult> {
  return db.transaction(async (tx) => {
    await tx.execute(identityLock(identity));
    const [link] = await tx
      .select({ userId: identities.userId })
      .from(identities)
      .where(
        sql`${identities.provider} = ${identity.provider} and ${identities.subject} = ${identity.subject}`,
      );

    if (link) {
      const [before] = await tx
        .select({ deletionRequestedAt: users.deletionRequestedAt })
        .from(users)
        .where(sql`${users.id} = ${link.userId}`)
        .for("update");
      const [blocked] = await tx.execute(
        sql`SELECT 1 FROM admin.suspensions WHERE user_id=${link.userId}`,
      );
      if (
        !before ||
        blocked ||
        (before.deletionRequestedAt &&
          now.getTime() - before.deletionRequestedAt.getTime() > 30 * 86400000)
      )
        return { ok: false as const, reason: "account_closed" as const };
      const [user] = await tx
        .update(users)
        .set({
          email: identity.email,
          name: identity.name,
          pictureUrl: identity.pictureUrl,
          lastSignInAt: now,
          deletionRequestedAt: null,
        })
        .where(sql`${users.id} = ${link.userId}`)
        .returning();
      if (!user) throw new Error(`Identity without its user ${link.userId}`);
      return {
        ok: true as const,
        user: publicUser(user),
        ...(await createSession(tx, user.id, client, now)),
        deletionCancelled: before?.deletionRequestedAt != null,
      };
    }

    await tx.execute(signUpLock);
    const email = identity.email.trim().toLowerCase();
    const [managed] = await tx.execute<{
      mode: string;
      capacity: number;
      public_enabled: boolean;
      approved: boolean;
    }>(sql`
      select mode,capacity,public_enabled,exists(select 1 from admin.approvals where email=${email}) approved
      from admin.policy where singleton for share`);
    const eligible = managed
      ? (managed.mode === "invite" && managed.approved) ||
        (managed.mode === "open" && managed.public_enabled)
      : policy.allowlist.includes(email);
    if (identity.provider !== "dev" && !eligible)
      return { ok: false as const, reason: "not_allowed" as const };
    const [count] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(users);
    if ((count?.n ?? 0) >= (managed?.capacity ?? policy.maxUsers)) {
      return { ok: false as const, reason: "full" as const };
    }

    const [user] = await tx
      .insert(users)
      .values({
        email: identity.email,
        name: identity.name,
        pictureUrl: identity.pictureUrl,
        lastSignInAt: now,
      })
      .returning();
    const [pocket] = await tx
      .insert(pockets)
      .values({})
      .returning({ id: pockets.id });
    if (!user || !pocket) throw new Error("signIn: insert failed");
    await tx.insert(identities).values({
      userId: user.id,
      provider: identity.provider,
      subject: identity.subject,
      emailAtLink: identity.email,
    });
    await tx
      .insert(pocketMembers)
      .values({ pocketId: pocket.id, userId: user.id, role: "owner" });
    return {
      ok: true as const,
      user: publicUser(user),
      ...(await createSession(tx, user.id, client, now)),
      deletionCancelled: false,
    };
  });
}

/** The user as the API shows it (`userSchema`). */
export function publicUser(user: {
  id: Id;
  email: string;
  name: string;
  pictureUrl: string | null;
}): User {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    pictureUrl: user.pictureUrl,
  };
}
