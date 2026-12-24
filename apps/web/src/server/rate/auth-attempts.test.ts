// The sign-in limit per IP (accounts plan, Task A4): 20 attempts per 15
// minutes over `auth_attempts`, kept 24 hours; the IP only as a salted hash.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  AUTH_ATTEMPTS_MAX,
  addressBlock,
  checkAuthRate,
  claimAuthAttempt,
  clientIp,
  hashIp,
  recordAuthAttempt,
  settleAuthAttempt,
} from "./auth-attempts";

const MIN = 60 * 1000;
const T0 = new Date("2026-12-12T09:00:00Z").getTime();
const at = (minutes: number) => new Date(T0 + minutes * MIN);
const A = hashIp("203.0.113.7", "salt");
const B = hashIp("198.51.100.1", "salt");

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await t.db.execute(sql`delete from ${schema.authAttempts}`);
});

async function attempts(ipHash: string, ...minutes: number[]) {
  for (const m of minutes) await recordAuthAttempt(t.db, ipHash, false, at(m));
}

describe("hashIp", () => {
  it("is the salted sha-256 in hex, never the IP", () => {
    expect(A).toMatch(/^[0-9a-f]{64}$/);
    expect(A).not.toContain("203.0.113.7");
    expect(hashIp("203.0.113.7", "salt")).toBe(A);
    expect(hashIp("203.0.113.7", "other salt")).not.toBe(A);
  });
});

describe("clientIp", () => {
  const req = (headers: Record<string, string>) =>
    new Request("http://localhost/api/auth/dev", { headers });
  it("reads CF-Connecting-IP, else the first X-Forwarded-For", () => {
    expect(
      clientIp(
        req({
          "cf-connecting-ip": "203.0.113.7",
          "x-forwarded-for": "10.0.0.1",
        }),
      ),
    ).toBe("203.0.113.7");
    expect(
      clientIp(req({ "x-forwarded-for": " 198.51.100.1 , 10.0.0.1" })),
    ).toBe("198.51.100.1");
    expect(clientIp(req({}))).toBe("unknown");
  });
});

describe("addressBlock", () => {
  it("counts an IPv6 address by its /64 and a mapped IPv4 one as itself", () => {
    const block = "2001:db8:1:2::/64";
    for (const ip of [
      "2001:db8:1:2::1",
      "2001:0DB8:1:2:aaaa:bbbb:cccc:dddd",
      "[2001:db8:1:2::9]",
      "2001:db8:1:2::1%en0",
    ]) {
      expect(addressBlock(ip), ip).toBe(block);
    }
    expect(addressBlock("2001:db8:1:3::1")).not.toBe(block);
    expect(addressBlock("::1")).toBe("0:0:0:0::/64");
    expect(addressBlock("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(addressBlock("203.0.113.7")).toBe("203.0.113.7");
    expect(addressBlock("unknown")).toBe("unknown");
  });
});

describe("checkAuthRate", () => {
  it("lets 20 attempts through in 15 minutes and refuses the 21st", async () => {
    expect(AUTH_ATTEMPTS_MAX).toBe(20);
    await attempts(A, ...Array.from({ length: 19 }, (_, i) => i * 0.5));
    expect(await checkAuthRate(t.db, A, at(10))).toEqual({ ok: true });
    await attempts(A, 10);
    // The oldest of the 20 (minute 0) leaves the window at minute 15.
    expect(await checkAuthRate(t.db, A, at(10))).toEqual({
      ok: false,
      retryAfterSeconds: 300,
    });
    expect(
      await checkAuthRate(t.db, A, new Date(at(15).getTime() - 1)),
    ).toEqual({ ok: false, retryAfterSeconds: 1 });
    expect(await checkAuthRate(t.db, A, at(15))).toEqual({ ok: true });
  });

  it("counts successes too, and each IP on its own", async () => {
    for (let i = 0; i < 20; i++) {
      await recordAuthAttempt(t.db, A, true, at(i * 0.1));
    }
    expect(await checkAuthRate(t.db, A, at(3))).toMatchObject({ ok: false });
    expect(await checkAuthRate(t.db, B, at(3))).toEqual({ ok: true });
  });

  it("ignores attempts older than 15 minutes", async () => {
    await attempts(A, ...Array.from({ length: 20 }, () => 0));
    expect(await checkAuthRate(t.db, A, at(15.01))).toEqual({ ok: true });
  });
});

describe("recordAuthAttempt", () => {
  it("forgets attempts older than a day", async () => {
    await attempts(A, 0);
    await recordAuthAttempt(t.db, B, true, at(25 * 60));
    const rows = await t.db.select().from(schema.authAttempts);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ipHash: B, ok: true });
  });
});

describe("claimAuthAttempt", () => {
  it("records the attempt before it counts, so a burst at once lets 20 through and no more", async () => {
    const claims = await Promise.all(
      Array.from({ length: 30 }, () => claimAuthAttempt(t.db, A, at(1))),
    );
    expect(claims.filter((c) => c.ok)).toHaveLength(AUTH_ATTEMPTS_MAX);
    // Refused attempts are not kept, so the wait never grows.
    const rows = await t.db.select().from(schema.authAttempts);
    expect(rows).toHaveLength(AUTH_ATTEMPTS_MAX);
    expect(rows.every((r) => r.ipHash === A && !r.ok)).toBe(true);
    for (const c of claims.filter((c) => !c.ok)) {
      expect(c).toEqual({ ok: false, retryAfterSeconds: 15 * 60 });
    }
    expect(await claimAuthAttempt(t.db, B, at(1))).toMatchObject({ ok: true });
  });

  it("refuses until the oldest of the last 20 leaves the window, and settles a success", async () => {
    await attempts(A, ...Array.from({ length: 19 }, (_, i) => i * 0.5));
    const last = await claimAuthAttempt(t.db, A, at(10));
    if (!last.ok) throw new Error("the 20th attempt is let through");
    await settleAuthAttempt(t.db, last.id, true);
    const [row] = await t.db
      .select()
      .from(schema.authAttempts)
      .where(sql`${schema.authAttempts.id} = ${last.id}`);
    expect(row).toMatchObject({ ok: true, at: at(10) });

    expect(await claimAuthAttempt(t.db, A, at(10))).toEqual({
      ok: false,
      retryAfterSeconds: 300,
    });
    expect(await claimAuthAttempt(t.db, A, at(15))).toMatchObject({
      ok: true,
    });
  });

  it("forgets attempts older than a day", async () => {
    await attempts(A, 0);
    await claimAuthAttempt(t.db, B, at(25 * 60));
    const rows = await t.db.select().from(schema.authAttempts);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ipHash: B });
  });
});
