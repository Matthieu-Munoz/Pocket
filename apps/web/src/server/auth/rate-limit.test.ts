import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { checkLoginRate, recordLoginAttempt } from "./rate-limit";

const MIN = 60 * 1000;
const T0 = new Date("2026-12-10T08:00:00Z").getTime();
const at = (minutes: number) => new Date(T0 + minutes * MIN);

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await t.db.execute(sql`delete from ${schema.loginAttempts}`);
});

async function fail(...minutes: number[]) {
  for (const m of minutes) await recordLoginAttempt(t.db, false, at(m));
}

describe("checkLoginRate", () => {
  it("lets four failures through", async () => {
    await fail(0, 1, 2, 3);
    expect(await checkLoginRate(t.db, at(3))).toEqual({ ok: true });
  });

  it("locks for 5 minutes after the 5th failure in 15 minutes", async () => {
    await fail(0, 1, 2, 3, 4);
    expect(await checkLoginRate(t.db, at(4))).toEqual({
      ok: false,
      retryAfterSeconds: 300,
    });
    expect(await checkLoginRate(t.db, at(6.5))).toEqual({
      ok: false,
      retryAfterSeconds: 150,
    });
    // Rounded up: never tells the client to come back too early.
    expect(await checkLoginRate(t.db, new Date(at(9).getTime() - 1))).toEqual({
      ok: false,
      retryAfterSeconds: 1,
    });
    expect(await checkLoginRate(t.db, at(9))).toEqual({ ok: true });
  });

  it("locks again after a further failure while the 15 minutes last", async () => {
    await fail(0, 1, 2, 3, 4, 10);
    expect(await checkLoginRate(t.db, at(10))).toEqual({
      ok: false,
      retryAfterSeconds: 300,
    });
  });

  it("ignores failures older than 15 minutes", async () => {
    await fail(0, 1, 2, 3, 16);
    expect(await checkLoginRate(t.db, at(16))).toEqual({ ok: true });
  });

  it("starts counting again after a successful login", async () => {
    await fail(0, 1, 2, 3);
    await recordLoginAttempt(t.db, true, at(4));
    await fail(5, 6, 7, 8);
    expect(await checkLoginRate(t.db, at(8))).toEqual({ ok: true });
    await fail(9);
    expect(await checkLoginRate(t.db, at(9))).toMatchObject({ ok: false });
  });
});

describe("recordLoginAttempt", () => {
  it("forgets attempts older than a day", async () => {
    await fail(0);
    await recordLoginAttempt(t.db, true, at(25 * 60));
    const rows = await t.db.select().from(schema.loginAttempts);
    expect(rows).toHaveLength(1);
    expect(rows[0].ok).toBe(true);
  });
});
