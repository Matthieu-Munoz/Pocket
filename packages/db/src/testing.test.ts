import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { sql } from "./index";
import { adminUrl, createTestDb } from "./testing";

const admin = postgres(adminUrl(), { max: 1 });
afterAll(() => admin.end());

async function databaseExists(name: string): Promise<boolean> {
  const rows = await admin`select 1 from pg_database where datname = ${name}`;
  return rows.length > 0;
}

describe("createTestDb", () => {
  it("creates a migrated, isolated database per call", async () => {
    const [a, b] = await Promise.all([createTestDb(), createTestDb()]);
    try {
      expect(a.url).not.toBe(b.url);
      const rows = await a.db.execute<{ n: number }>(
        sql`select count(*)::int as n from drizzle.__drizzle_migrations`,
      );
      expect(rows[0]?.n).toBeGreaterThan(0);
    } finally {
      await a.drop();
      await b.drop();
    }
  });

  it("drop() removes the database", async () => {
    const t = await createTestDb();
    const name = new URL(t.url).pathname.slice(1);
    expect(await databaseExists(name)).toBe(true);
    await t.drop();
    expect(await databaseExists(name)).toBe(false);
  });
});
