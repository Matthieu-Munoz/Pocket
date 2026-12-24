// The console's own rules, through `dispatch` and the restricted database
// login it runs with: passkeys, sessions, recovery, the journal and the
// limits.
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type Command, pathFor } from "../commands";
import { configSchema, type DB } from "./access";
import { dispatch } from "./handler";
import { noteListing } from "./journal";
import { SoftwarePasskey } from "./passkey.testing";

const cfg = configSchema.parse({
  ADMIN_ORIGIN: "https://admin.pocket-app.fr",
  WEBAUTHN_RP_ID: "admin.pocket-app.fr",
  CF_ACCESS_TEAM_DOMAIN: "example.cloudflareaccess.com",
  CF_ACCESS_AUD: "a".repeat(64),
  ADMIN_OWNER_EMAIL: "owner@example.org",
  ADMIN_SESSION_SECRET: "s".repeat(32),
  ADMIN_DATABASE_URL: "postgres://localhost/example",
});
const grants = readFileSync("../../deploy/admin/grants.sql", "utf8");
const role = `admin_test_${randomBytes(8).toString("hex")}`;
const provision = () => t.db.$client.unsafe(grants.replaceAll(':"role"', role));
let t: TestDb, db: DB, user: string;

beforeAll(async () => {
  t = await createTestDb();
  const sql = t.db.$client;
  const pass = randomBytes(20).toString("hex");
  await sql.unsafe(`create role ${role} login password '${pass}'`);
  await provision();
  const url = new URL(t.url);
  url.username = role;
  url.password = pass;
  db = postgres(url.href);
  await sql`insert into admin.policy(mode,capacity) values('invite',50)`;
}, 30000);
afterAll(async () => {
  await db?.end();
  if (t) {
    await t.db.$client.unsafe(`drop owned by ${role}`);
    await t.db.$client.unsafe(`drop role ${role}`);
    await t.drop();
  }
});
beforeEach(async () => {
  const sql = t.db.$client;
  await sql`truncate admin.audit,admin.credentials,admin.sessions,admin.challenges,admin.enrollment`;
  await sql`delete from users`;
  const [p] =
    await sql`insert into users(name,email) values ('Camille','camille@example.org') returning id`;
  user = p.id;
});

const journal = () =>
  t.db
    .$client`select action,target,reason,outcome from admin.audit order by id`;
const sessions = async () =>
  (await t.db.$client`select 1 from admin.sessions`).length;

/** One browser of the owner's: its cookie follows the answers. */
function browser() {
  let secret = "";
  const send = async (path: string, init: RequestInit) => {
    const res = await dispatch(
      new Request(`${cfg.ADMIN_ORIGIN}/api/admin/${path}`, init),
      path.split("?")[0],
      db,
      cfg,
      "owner",
      secret,
    );
    const cookie = res.headers.get("set-cookie");
    if (cookie) secret = cookie.split(";")[0].split("=")[1];
    return res.json();
  };
  const post = (path: string, body: unknown) =>
    send(path, {
      method: "POST",
      headers: {
        origin: cfg.ADMIN_ORIGIN,
        "content-type": "application/json",
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  return {
    get secret() {
      return secret;
    },
    get: (path: string) => send(path, { method: "GET" }),
    post,
    async enroll(key: SoftwarePasskey, code: string) {
      const { id, options } = await post("auth/begin", { code });
      return post("auth/finish", {
        operation: "enroll",
        proof: { id, response: key.register(options.challenge) },
      });
    },
    async login(key: SoftwarePasskey) {
      const { id, options } = await post("auth/begin", {});
      return post("auth/finish", {
        operation: "login",
        proof: { id, response: key.authenticate(options.challenge) },
      });
    },
    async prove(key: SoftwarePasskey, command: Command) {
      const { id, options } = await post("auth/begin", { command });
      return { id, response: key.authenticate(options.challenge) };
    },
  };
}

/** What `activate.sh` leaves in the database: a permit for one first key. */
async function permit() {
  const code = randomBytes(32).toString("hex");
  await t.db
    .$client`insert into admin.enrollment(digest,expires_at) values(${createHash("sha256").update(code).digest("hex")},now()+interval '15 minutes')`;
  return code;
}
async function enrolled() {
  const key = new SoftwarePasskey(cfg);
  const b = browser();
  await b.enroll(key, await permit());
  return { key, b };
}
const suspend = (): Command => ({
  type: "account",
  id: user,
  op: "suspend",
  reason: "security",
});

describe("passkeys", () => {
  it("enrolls the first key with a permit that works once", async () => {
    const code = await permit();
    const b = browser();
    await b.enroll(new SoftwarePasskey(cfg), code);
    expect(await b.get("auth/state")).toMatchObject({
      active: true,
      enrolled: true,
    });
    await expect(
      browser().enroll(new SoftwarePasskey(cfg), code),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("signs in with the enrolled key, and with no other", async () => {
    const { key } = await enrolled();
    const b = browser();
    await expect(b.login(new SoftwarePasskey(cfg))).rejects.toMatchObject({
      status: 403,
    });
    expect((await b.get("auth/state")).active).toBe(false);
    await b.login(key);
    expect((await b.get("auth/state")).active).toBe(true);
  });

  it("a login ends the same browser's previous session, not another browser's", async () => {
    const { key, b } = await enrolled();
    const other = browser();
    await other.login(key);
    const before = b.secret;
    await b.login(key);
    expect(b.secret).not.toBe(before);
    expect(await sessions()).toBe(2);
    const old = await dispatch(
      new Request(`${cfg.ADMIN_ORIGIN}/api/admin/auth/state`),
      "auth/state",
      db,
      cfg,
      "owner",
      before,
    );
    expect((await old.json()).active).toBe(false);
    expect((await other.get("auth/state")).active).toBe(true);
  });

  it("a confirmation serves its own command, in its own session, once", async () => {
    const { key, b } = await enrolled();
    const other = browser();
    await other.login(key);
    const command = suspend();
    const proof = await b.prove(key, command);
    await expect(
      b.post(pathFor(command), {
        command: { ...command, op: "end_all" },
        proof,
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      other.post(pathFor(command), { command, proof }),
    ).rejects.toMatchObject({ status: 403 });
    await b.post(pathFor(command), { command, proof });
    await expect(
      b.post(pathFor(command), { command, proof }),
    ).rejects.toMatchObject({ status: 403 });
    const [person] = await db`select suspended_at from admin.people`;
    expect(person.suspended_at).toBeTruthy();
  });

  it("after a recovery only the new key opens the console", async () => {
    const { key, b } = await enrolled();
    // activate.sh --recover, then its permit.
    await t.db
      .$client`truncate admin.credentials,admin.sessions,admin.challenges`;
    const code = await permit();
    expect(await b.get("auth/state")).toMatchObject({
      active: false,
      enrolled: false,
    });
    const next = new SoftwarePasskey(cfg);
    await b.enroll(next, code);
    await expect(browser().login(key)).rejects.toMatchObject({ status: 403 });
    await expect(browser().login(next)).resolves.toEqual({ ok: true });
  });
});

describe("the journal", () => {
  it("holds one row per account command, written with the command", async () => {
    const { key, b } = await enrolled();
    const command = suspend();
    await b.post(pathFor(command), {
      command,
      proof: await b.prove(key, command),
    });
    expect((await journal()).slice(1)).toEqual([
      { action: "suspend", target: user, reason: "security", outcome: "ok" },
    ]);
  });

  it("gets its row from the function itself, or the command does not happen", async () => {
    await db`select admin.account_command(${user}::uuid,'suspend',null,'someone','support')`;
    expect(await journal()).toEqual([
      { action: "suspend", target: user, reason: "support", outcome: "ok" },
    ]);
    for (const [op, actor, reason] of [
      ["restore", "", "support"],
      ["restore", null, "support"],
      ["restore", "someone", null],
      ["restore", "someone", "because"],
      ["request_delete", "someone", "support"],
    ])
      await expect(
        db`select admin.account_command(${user}::uuid,${op},null,${actor},${reason})`,
      ).rejects.toMatchObject({ code: "P0001" });
    expect(await journal()).toHaveLength(1);
    const [person] = await db`select * from admin.people`;
    expect(person.suspended_at).toBeTruthy();
    expect(person.deletion_requested_at).toBeNull();
  });

  it("names the database login when the operator's session gives no actor", async () => {
    await t.db.$client`select admin.account_command(${user},'suspend',null)`;
    const [row] = await t.db
      .$client`select actor,action,reason,session_user::text as login from admin.audit`;
    expect(row).toMatchObject({ action: "suspend", reason: null });
    expect(row.actor).toBe(row.login);
  });

  it("keeps the operation, account and reason of a refused command", async () => {
    const { b } = await enrolled();
    const command = suspend();
    const proof = {
      id: "0193a5b2-7c00-7000-8000-0000000000aa",
      response: { id: "none" },
    };
    await expect(
      b.post(pathFor(command), { command, proof }),
    ).rejects.toMatchObject({ status: 403 });
    const missing = { ...command, id: "0193a5b2-7c00-7000-8000-0000000000ab" };
    await expect(
      b.post(pathFor(missing), { command: missing, proof }),
    ).rejects.toMatchObject({ status: 403 });
    const policy: Command = {
      type: "registration",
      mode: "closed",
      capacity: 5,
      revision: 1,
    };
    await expect(
      b.post(pathFor(policy), { command: policy, proof }),
    ).rejects.toMatchObject({ status: 403 });
    expect((await journal()).slice(1)).toEqual([
      {
        action: "suspend",
        target: user,
        reason: "security",
        outcome: "refused",
      },
      {
        action: "suspend",
        target: null,
        reason: "security",
        outcome: "refused",
      },
      {
        action: "registration.closed.5",
        target: null,
        reason: null,
        outcome: "refused",
      },
    ]);
  });

  it("bounds the refusals before sign-in, and still takes a signed-in one after", async () => {
    const { b } = await enrolled();
    const outside = browser();
    for (let i = 0; i < 25; i++)
      await expect(
        outside.post("auth/begin", { code: "x".repeat(64) }),
      ).rejects.toMatchObject({ status: 403 });
    const refused = async () =>
      (await journal()).filter((r) => r.outcome === "refused").length;
    expect(await refused()).toBe(20);
    // One row says that more followed.
    expect(
      (await journal()).filter((r) => r.action === "refusals_limit"),
    ).toHaveLength(1);
    await expect(
      b.post(pathFor(suspend()), { command: suspend() }),
    ).rejects.toThrow();
    expect(await refused()).toBe(21);
  });

  it("notes searches made at once as one", async () => {
    // Open connections first, so the calls really overlap.
    await Promise.all(Array.from({ length: 8 }, () => db`select 1`));
    await Promise.all(
      Array.from({ length: 8 }, () => noteListing(db, "actor", "search")),
    );
    expect(await journal()).toHaveLength(1);
  });

  it("notes a search and the overview, without the words searched", async () => {
    const { b } = await enrolled();
    const found = await b.post("users", { search: { q: "camille@" } });
    expect(found).toHaveLength(1);
    await b.post("users", { search: { q: "camille@example" } });
    await b.get("overview?from=2026-01-01&to=2026-01-02");
    const rows = (await journal()).slice(1);
    // Letters typed within a minute are one search.
    expect(rows.map((r) => r.action)).toEqual(["search", "overview"]);
    expect(JSON.stringify(rows)).not.toContain("camille");
  });
});

describe("limits", () => {
  const body = (size: number) => {
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= size) return controller.close();
        sent += 16384;
        controller.enqueue(new Uint8Array(16384).fill(32));
      },
    });
    return { stream, sent: () => sent };
  };

  it("stops reading a body past 64 KiB when no length is announced", async () => {
    const big = body(10_000_000);
    await expect(
      dispatch(
        new Request(`${cfg.ADMIN_ORIGIN}/api/admin/auth/begin`, {
          method: "POST",
          headers: {
            origin: cfg.ADMIN_ORIGIN,
            "content-type": "application/json",
          },
          body: big.stream,
          duplex: "half",
        } as RequestInit),
        "auth/begin",
        db,
        cfg,
        "owner",
        "",
      ),
    ).rejects.toMatchObject({ status: 413 });
    expect(big.sent()).toBeLessThan(200_000);
  });
});

describe("grants.sql", () => {
  it("takes back what the role was granted on the admin and public schemas", async () => {
    const sql = t.db.$client;
    await sql.unsafe(
      `grant all on admin.audit,public.users to ${role}; grant update(name) on public.users to ${role}; grant execute on function admin.account_command(uuid,text,uuid) to ${role}`,
    );
    await provision();
    for (const statement of [
      "select 1 from public.users",
      "update public.users set name='x'",
      "delete from admin.audit",
      "update admin.audit set actor='x'",
      "insert into admin.audit(actor,action,at) values('a','b',now())",
      "insert into admin.audit(actor,action,id) values('a','b',uuidv7())",
      `select admin.account_command('${user}','suspend',null)`,
      `select admin.apply_account_command('${user}','suspend',null)`,
      "select 1 from admin.suspensions",
    ])
      await expect(db.unsafe(statement)).rejects.toMatchObject({
        code: "42501",
      });
    await db`insert into admin.audit(actor,action) values('a','b')`;
  });

  it("stops when the role would hold more: a membership, or default privileges", async () => {
    const sql = t.db.$client;
    await sql.unsafe(`grant pg_read_all_data to ${role}`);
    await expect(provision()).rejects.toThrow(/member of pg_read_all_data/);
    await sql.unsafe(`revoke pg_read_all_data from ${role}`);
    await sql.unsafe(
      `alter default privileges in schema public grant select on tables to ${role}`,
    );
    await expect(provision()).rejects.toThrow(/default privileges/i);
    await sql.unsafe(
      `alter default privileges in schema public revoke select on tables from ${role}`,
    );
    await provision();
  });
});
