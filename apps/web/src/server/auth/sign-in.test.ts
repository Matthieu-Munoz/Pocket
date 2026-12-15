// signIn (accounts plan, Task A1, minus tenancy; local-first plan, Task A1):
// a first sign-in makes a user, their identity, their Pocket and the owner
// membership, only for an allowlisted email; a known identity just signs in.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readSession, SESSION_LIFETIME_MS } from "./sessions";
import { type IdentityInput, type SignInPolicy, signIn } from "./sign-in";

const NOW = new Date("2026-12-12T09:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

let t: TestDb;
let n = 0;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});

/** A fresh Google identity with an allowlisted email. */
function google(overrides: Partial<IdentityInput> = {}): IdentityInput {
  n += 1;
  return {
    provider: "google",
    subject: `sub-${n}-${Math.random().toString(36).slice(2)}`,
    email: `person${n}@example.fr`,
    name: `Person ${n}`,
    pictureUrl: null,
    ...overrides,
  };
}

const open = (identity: IdentityInput): SignInPolicy => ({
  allowlist: [identity.email.toLowerCase()],
  maxUsers: 1000,
});

async function counts() {
  const one = async (table: string) => {
    const [row] = await t.db.execute<{ n: number }>(
      sql.raw(`select count(*)::int as n from ${table}`),
    );
    return row?.n ?? 0;
  };
  return {
    users: await one("users"),
    identities: await one("identities"),
    pockets: await one("pockets"),
    members: await one("pocket_members"),
    sessions: await one("sessions"),
  };
}

async function memberships(userId: string) {
  return t.db
    .select()
    .from(schema.pocketMembers)
    .where(sql`${schema.pocketMembers.userId} = ${userId}`);
}

describe("signIn, a new identity", () => {
  it("creates the user, the identity, the Pocket and the owner membership, and a session", async () => {
    const identity = google({
      email: "Owner@Example.fr",
      name: "Matthieu",
      pictureUrl: "https://lh3.googleusercontent.com/a/photo",
    });
    const before = await counts();
    const result = await signIn(
      t.db,
      identity,
      "mobile",
      { allowlist: ["owner@example.fr"], maxUsers: 50 },
      NOW,
    );
    if (!result.ok) throw new Error(result.reason);
    expect(result.deletionCancelled).toBe(false);
    expect(result.user).toEqual({
      id: expect.any(String),
      email: "Owner@Example.fr",
      name: "Matthieu",
      pictureUrl: "https://lh3.googleusercontent.com/a/photo",
    });
    expect(result.expiresAt.getTime()).toBe(
      NOW.getTime() + SESSION_LIFETIME_MS.mobile,
    );
    expect(await counts()).toEqual({
      users: before.users + 1,
      identities: before.identities + 1,
      pockets: before.pockets + 1,
      members: before.members + 1,
      sessions: before.sessions + 1,
    });
    const [member] = await memberships(result.user.id);
    expect(member).toMatchObject({ role: "owner" });
    const session = await readSession(t.db, result.token, NOW);
    expect(session).toMatchObject({
      userId: result.user.id,
      client: "mobile",
      deviceId: null,
    });
    const [link] = await t.db
      .select()
      .from(schema.identities)
      .where(sql`${schema.identities.userId} = ${result.user.id}`);
    expect(link).toMatchObject({
      provider: "google",
      subject: identity.subject,
      emailAtLink: "Owner@Example.fr",
    });
  });

  it("refuses an email outside POCKET_SIGNUP_ALLOWLIST and stores nothing", async () => {
    const before = await counts();
    const stranger = google({ email: "stranger@example.fr" });
    expect(
      await signIn(
        t.db,
        stranger,
        "web",
        { allowlist: ["owner@example.fr"], maxUsers: 50 },
        NOW,
      ),
    ).toEqual({ ok: false, reason: "not_allowed" });
    expect(
      await signIn(t.db, stranger, "web", { allowlist: [], maxUsers: 50 }, NOW),
    ).toEqual({ ok: false, reason: "not_allowed" });
    expect(await counts()).toEqual(before);
  });

  it("refuses with `full` at POCKET_MAX_USERS and stores nothing; a known user still signs in", async () => {
    const known = google();
    const first = await signIn(t.db, known, "web", open(known), NOW);
    expect(first.ok).toBe(true);
    const { users } = await counts();

    const before = await counts();
    const late = google();
    expect(
      await signIn(t.db, late, "web", { ...open(late), maxUsers: users }, NOW),
    ).toEqual({ ok: false, reason: "full" });
    expect(await counts()).toEqual(before);

    const again = await signIn(
      t.db,
      known,
      "web",
      { allowlist: [], maxUsers: users },
      NOW,
    );
    expect(again.ok).toBe(true);
  });

  it("lets the dev sign-in create a user without the allowlist (it never runs in production), within the cap", async () => {
    const dev: IdentityInput = {
      provider: "dev",
      subject: "dev:e2e@pocket.test",
      email: "e2e@pocket.test",
      name: "e2e",
      pictureUrl: null,
    };
    const { users } = await counts();
    expect(
      await signIn(t.db, dev, "web", { allowlist: [], maxUsers: users }, NOW),
    ).toEqual({ ok: false, reason: "full" });
    const result = await signIn(
      t.db,
      dev,
      "web",
      { allowlist: [], maxUsers: 1000 },
      NOW,
    );
    expect(result.ok).toBe(true);
  });

  it("makes one user and one Pocket from two first sign-ins at once (Review Focus 2)", async () => {
    const identity = google();
    const before = await counts();
    const [web, phone] = await Promise.all([
      signIn(t.db, identity, "web", open(identity), NOW),
      signIn(t.db, identity, "mobile", open(identity), NOW),
    ]);
    if (!web.ok || !phone.ok) throw new Error("sign-in refused");
    expect(web.user.id).toBe(phone.user.id);
    expect(web.token).not.toBe(phone.token);
    const after = await counts();
    expect(after.users).toBe(before.users + 1);
    expect(after.pockets).toBe(before.pockets + 1);
    expect(after.sessions).toBe(before.sessions + 2);
    expect(await memberships(web.user.id)).toHaveLength(1);
  });
});

describe("signIn, a known identity", () => {
  it("refreshes the email, name and picture and creates no Pocket", async () => {
    const identity = google();
    const first = await signIn(t.db, identity, "web", open(identity), NOW);
    if (!first.ok) throw new Error(first.reason);
    const before = await counts();

    const later = new Date(NOW.getTime() + DAY);
    const second = await signIn(
      t.db,
      {
        ...identity,
        email: "renamed@example.fr",
        name: "Renamed",
        pictureUrl: "https://lh3.googleusercontent.com/a/new",
      },
      "mobile",
      { allowlist: [], maxUsers: 0 },
      later,
    );
    if (!second.ok) throw new Error(second.reason);
    expect(second.user).toEqual({
      id: first.user.id,
      email: "renamed@example.fr",
      name: "Renamed",
      pictureUrl: "https://lh3.googleusercontent.com/a/new",
    });
    expect(second.deletionCancelled).toBe(false);
    const after = await counts();
    expect(after.pockets).toBe(before.pockets);
    expect(after.users).toBe(before.users);
    const [user] = await t.db
      .select()
      .from(schema.users)
      .where(sql`${schema.users.id} = ${first.user.id}`);
    expect(user?.lastSignInAt.getTime()).toBe(later.getTime());
  });

  it("clears a pending deletion and says so", async () => {
    const identity = google();
    const first = await signIn(t.db, identity, "web", open(identity), NOW);
    if (!first.ok) throw new Error(first.reason);
    await t.db
      .update(schema.users)
      .set({ deletionRequestedAt: NOW })
      .where(sql`${schema.users.id} = ${first.user.id}`);

    const second = await signIn(t.db, identity, "web", open(identity), NOW);
    if (!second.ok) throw new Error(second.reason);
    expect(second.deletionCancelled).toBe(true);
    const [user] = await t.db
      .select()
      .from(schema.users)
      .where(sql`${schema.users.id} = ${first.user.id}`);
    expect(user?.deletionRequestedAt).toBeNull();

    const third = await signIn(t.db, identity, "web", open(identity), NOW);
    expect(third.ok && third.deletionCancelled).toBe(false);
  });
});

describe("managed accounts", () => {
  it("applies registration changes only to new users, and respects suspension and the purge window", async () => {
    const person = google();
    const known = await signIn(t.db, person, "web", open(person), NOW);
    if (!known.ok) throw new Error("setup");
    const uid = known.user.id;
    await t.db.execute(
      sql`insert into admin.policy(mode,capacity) values('closed',999)`,
    );
    const fresh = google();
    expect((await signIn(t.db, fresh, "web", open(fresh), NOW)).ok).toBe(false);
    expect((await signIn(t.db, person, "web", open(person), NOW)).ok).toBe(
      true,
    );
    await t.db.execute(
      sql`select admin.account_command(${uid},'suspend',null)`,
    );
    expect(await readSession(t.db, known.token, NOW)).toBeNull();
    expect(await signIn(t.db, person, "web", open(person), NOW)).toEqual({
      ok: false,
      reason: "account_closed",
    });
    await t.db.execute(
      sql`select admin.account_command(${uid},'restore',null)`,
    );
    expect((await signIn(t.db, person, "web", open(person), NOW)).ok).toBe(
      true,
    );
    await t.db.execute(sql`update admin.policy set mode='open'`);
    expect((await signIn(t.db, fresh, "web", open(fresh), NOW)).ok).toBe(false);
    await t.db.execute(sql`update admin.policy set mode='invite'`);
    await t.db.execute(
      sql`insert into admin.approvals(email) values(${fresh.email})`,
    );
    expect(
      (await signIn(t.db, fresh, "web", { allowlist: [], maxUsers: 0 }, NOW))
        .ok,
    ).toBe(true);
    await t.db.execute(
      sql`update admin.policy set mode='open',public_enabled=true`,
    );
    expect(
      (await signIn(t.db, google(), "web", { allowlist: [], maxUsers: 0 }, NOW))
        .ok,
    ).toBe(true);
    await t.db.execute(
      sql`select admin.account_command(${uid},'request_delete',null)`,
    );
    await t.db.execute(
      sql`update users set deletion_requested_at='2026-10-01' where id=${uid}`,
    );
    expect(await signIn(t.db, person, "web", open(person), NOW)).toEqual({
      ok: false,
      reason: "account_closed",
    });
  });

  it("two first sign-ins at once under the managed cap make one account", async () => {
    const [row] = await t.db.execute<{ n: number }>(
      sql`select count(*)::int as n from users`,
    );
    await t.db.execute(
      sql`update admin.policy set mode='open',public_enabled=true,capacity=${(row?.n ?? 0) + 1}`,
    );
    const none = { allowlist: [], maxUsers: 0 };
    const results = await Promise.all([
      signIn(t.db, google(), "web", none, NOW),
      signIn(t.db, google(), "web", none, NOW),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, reason: "full" });
  });
});
