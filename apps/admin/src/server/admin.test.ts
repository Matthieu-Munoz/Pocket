import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { generateKeyPair, SignJWT } from "jose";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { configSchema, type DB, hash, identity, session } from "./access";
import { perform } from "./commands";
import { dispatch } from "./handler";
import { overview, profile, system } from "./reports";

const cfg = configSchema.parse({
  ADMIN_ORIGIN: "https://admin.pocket-app.fr",
  WEBAUTHN_RP_ID: "admin.pocket-app.fr",
  CF_ACCESS_TEAM_DOMAIN: "example.cloudflareaccess.com",
  CF_ACCESS_AUD: "a".repeat(64),
  ADMIN_OWNER_EMAIL: "owner@example.org",
  ADMIN_SESSION_SECRET: "s".repeat(32),
  ADMIN_DATABASE_URL: "postgres://localhost/example",
});
let t: TestDb, db: DB;
const role = `admin_test_${randomBytes(8).toString("hex")}`;
let user: string;
beforeAll(async () => {
  t = await createTestDb();
  const sql = t.db.$client;
  const pass = randomBytes(20).toString("hex");
  await sql.unsafe(`create role ${role} login password '${pass}'`);
  await sql.unsafe(
    readFileSync("../../deploy/admin/grants.sql", "utf8").replaceAll(
      ':"role"',
      role,
    ),
  );
  const url = new URL(t.url);
  url.username = role;
  url.password = pass;
  db = postgres(url.href);
  const [p] =
    await sql`insert into users(name,email) values ('Camille','camille@example.org') returning id`;
  user = p.id;
  await sql`insert into admin.policy(mode,capacity) values('invite',50)`;
}, 30000);
afterAll(async () => {
  await db?.end();
  if (t) {
    const sql = t.db.$client;
    await sql.unsafe(`drop owned by ${role}`);
    await sql.unsafe(`drop role ${role}`);
    await t.drop();
  }
});
it("checks signed identity, hostname, audience and exact owner", async () => {
  const pair = await generateKeyPair("RS256");
  const jwt = await new SignJWT({ email: cfg.ADMIN_OWNER_EMAIL })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(`https://${cfg.CF_ACCESS_TEAM_DOMAIN}`)
    .setAudience(cfg.CF_ACCESS_AUD)
    .setSubject("owner")
    .setExpirationTime("5m")
    .sign(pair.privateKey);
  const headers = new Headers({
    host: cfg.WEBAUTHN_RP_ID,
    "cf-access-jwt-assertion": jwt,
  });
  const verify = async () => pair.publicKey;
  expect(await identity(headers, cfg, verify)).toBe("owner");
  for (const patch of [
    { ADMIN_OWNER_EMAIL: "other@example.org" },
    { CF_ACCESS_AUD: "b".repeat(64) },
  ])
    await expect(
      identity(headers, { ...cfg, ...patch }, verify),
    ).rejects.toThrow();
  headers.set("host", "wrong");
  await expect(identity(headers, cfg, verify)).rejects.toThrow();
});
it("exposes only the designated metadata and reports missing measurements", async () => {
  for (const table of [
    "accounts",
    "users",
    "sessions",
    "key_envelopes",
    "sync_records",
    "transactions",
  ])
    await expect(
      db.unsafe(`select * from public.${table} limit 0`),
    ).rejects.toMatchObject({ code: "42501" });
  await expect(
    db`update admin.policy set public_enabled=true`,
  ).rejects.toMatchObject({ code: "42501" });
  const info = await profile(db, user, "actor");
  expect(info.user.name).toBe("Camille");
  expect(info.user.picture_url).toBeUndefined();
  const report = await overview(db, { from: "2026-01-01", to: "2026-01-07" });
  expect(report.summary.accounts).toBe(1);
  await t.db.$client`select admin.snapshot()`;
  expect(
    await db`select name from admin.job_history where name='snapshot'`,
  ).toHaveLength(2);
  expect(report.days).toHaveLength(7);
  expect(report.days[0].attempts).toBeNull();
});
it("runs the account function on the catalog's types, never on a type the role declares in its own temporary schema", async () => {
  // The function runs as the migrator. If its search path let pg_temp come
  // first, the restricted role could swap a type it uses for its own and run
  // code as the owner. This domain refuses every value, so the call fails if
  // the function picks it up and succeeds once pg_temp is searched last.
  const own = await db.reserve();
  try {
    await own`create domain pg_temp.timestamptz as pg_catalog.timestamptz check (false)`;
    await expect(
      own`select admin.account_command(${user}::uuid, 'restore', null, 'actor', 'support')`,
    ).resolves.toBeDefined();
  } finally {
    own.release();
  }
});
it("requires a live session and exact origin, and expires idle and absolute sessions", async () => {
  const digest = hash(cfg, "secret");
  const req = new Request(`${cfg.ADMIN_ORIGIN}/api/admin/users`);
  await expect(
    dispatch(req, "users", db, cfg, "owner", ""),
  ).rejects.toMatchObject({ status: 401 });
  await db`insert into admin.sessions(digest,subject) values(${digest},'owner')`;
  expect(await session(db, digest, "owner")).toBeGreaterThan(7 * 3600000);
  await expect(
    dispatch(
      new Request(req, {
        headers: {
          "sec-fetch-site": "same-site",
          origin: "https://pocket-app.fr",
        },
      }),
      "users",
      db,
      cfg,
      "owner",
      "secret",
    ),
  ).rejects.toMatchObject({ status: 403 });
  expect(await session(db, digest, "other")).toBe(0);
  await expect(
    dispatch(
      new Request(req, { method: "POST" }),
      "auth/logout",
      db,
      cfg,
      "owner",
      "secret",
    ),
  ).rejects.toMatchObject({ status: 403 });
  await db`update admin.sessions set seen_at=now()-interval '31 minutes'`;
  expect(await session(db, digest, "owner")).toBe(0);
  await db`update admin.sessions set seen_at=now(),created_at=now()-interval '9 hours'`;
  expect(await session(db, digest, "owner")).toBe(0);
});
it("applies atomic account commands and gated registration policy changes", async () => {
  const command = (
    op: "suspend" | "restore" | "request_delete" | "cancel_delete",
  ) =>
    db.begin((tx) =>
      perform(tx, "actor", {
        type: "account",
        id: user,
        op,
        reason: "verified_request",
      }),
    );
  await command("suspend");
  expect((await profile(db, user, "actor")).user.suspended_at).toBeTruthy();
  await command("restore");
  await command("request_delete");
  await command("cancel_delete");
  const { events } = await profile(db, user, "actor");
  expect(events.slice(0, 4).map((e) => e.action)).toEqual([
    "cancel_delete",
    "request_delete",
    "restore",
    "suspend",
  ]);
  await expect(
    db.begin((tx) =>
      perform(tx, "actor", {
        type: "registration",
        mode: "open",
        capacity: 80,
        revision: 1,
      }),
    ),
  ).rejects.toMatchObject({ status: 409 });
  await db.begin((tx) =>
    perform(tx, "actor", {
      type: "registration",
      mode: "closed",
      capacity: 1,
      revision: 1,
    }),
  );
  expect((await db`select mode from admin.policy`)[0].mode).toBe("closed");
});

it("keeps origin health and release data when the public probe is challenged", async () => {
  const mock = vi.fn(async (url: string, _options: RequestInit) => {
    if (url === "https://pocket-app.fr/api/health")
      return new Response("challenge", {
        status: 403,
        headers: { "cf-mitigated": "challenge" },
      });
    if (url === "http://web:3000/api/health")
      return Response.json({ status: "ok", version: "release", db: "ok" });
    if (url === "http://web:3000/api/app/release")
      return Response.json({
        versionName: "1.0",
        versionCode: 3,
        commit: "test",
        publishedAt: "2026-12-15",
      });
    throw new Error("Unexpected destination");
  });
  vi.stubGlobal("fetch", mock);
  try {
    const report = await system(db);
    expect(report.health?.status).toBe("ok");
    expect(report.release?.versionCode).toBe(3);
    expect(report.publicStatus).toBe("challenge");
    for (const [, opts] of mock.mock.calls) {
      expect(opts.headers).toBeUndefined();
      expect(opts.redirect).toBe("error");
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each([
  [503, "ok", "ok"],
  [503, "degraded", "down"],
  [200, "ok", "down"],
] as const)(
  "keeps HTTP %i with status %s and db %s out of healthy services",
  async (code, status, dbState) => {
    const mock = vi.fn(async (url: string) => {
      if (url.endsWith("/app/release"))
        return Response.json(
          {
            versionName: "1.0",
            versionCode: 3,
            commit: "stale",
            publishedAt: "2026-12-15",
          },
          { status: 503 },
        );
      return Response.json(
        { status, db: dbState, version: "release" },
        { status: code },
      );
    });
    vi.stubGlobal("fetch", mock);
    try {
      const report = await system(db);
      expect
        .soft(report.health)
        .toEqual({ status: "degraded", db: dbState, version: "release" });
      expect.soft(report.publicStatus).toBe("degraded");
      expect.soft(report.release).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  },
);

it("keeps legacy free text out of diagnostic fields and version groups", async () => {
  const sql = t.db.$client;
  const [p] = await sql`insert into pockets default values returning id`;
  for (const [platform, version] of [
    ["android", "Personal Name 13"],
    ["android", "1.2.3 (456)"],
    ["android", null],
    ["web", "cafed00d"],
  ] as const) {
    await sql`insert into devices(pocket_id,user_id,platform,label,public_key,app_version) values(${p.id},${user},${platform},'Pixel',${randomBytes(32)},${version})`;
  }
  const info = await profile(db, user, "actor");
  expect(info.devices.map((d) => d.app_version)).toEqual(
    expect.arrayContaining([null, null, "1.2.3 (456)", "cafed00d"]),
  );
  expect(JSON.stringify(info)).not.toContain("Personal Name 13");
  const data = await overview(db, { from: "2026-01-01", to: "2026-01-01" });
  expect(data.versions).toContainEqual({
    platform: "android",
    version: "Non renseignée",
    total: 2,
  });
  expect(JSON.stringify(data)).not.toContain("Personal Name 13");
});
