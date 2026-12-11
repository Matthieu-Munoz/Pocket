// The sign-in limit per IP (accounts plan, Task A4): 20 attempts per 15
// minutes over `auth_attempts`, kept 24 hours; the IP only as a salted hash.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  AUTH_ATTEMPTS_MAX,
  checkAuthRate,
  clientIp,
  hashIp,
  recordAuthAttempt,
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
