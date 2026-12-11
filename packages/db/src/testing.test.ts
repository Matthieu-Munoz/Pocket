import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { sql } from "./index";
import { adminUrl, createTestDb, dropTestDbs } from "./testing";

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

  it("copies a template, rows included, without migrating again", async () => {
    const template = await createTestDb();
    await template.db.execute(sql`create table marker (n int)`);
    await template.db.execute(sql`insert into marker values (7)`);
    await template.close();
    const copy = await createTestDb({
      name: `${template.name}_copy`,
      template: template.name,
    });
    try {
      expect(copy.name).toBe(`${template.name}_copy`);
      const rows = await copy.db.execute<{ n: number }>(
        sql`select n from marker`,
      );
      expect(rows[0]?.n).toBe(7);
    } finally {
      await copy.drop();
      await dropTestDbs(template.name);
    }
  });

  it("dropTestDbs drops every database with the prefix, and only those", async () => {
    const prefix = `pocket_test_prefix_${process.pid}_`;
    const a = await createTestDb({ name: `${prefix}a` });
    const b = await createTestDb({ name: `${prefix}b` });
    const other = await createTestDb();
    await a.close();
    try {
      await dropTestDbs(prefix);
      expect(await databaseExists(a.name)).toBe(false);
      expect(await databaseExists(b.name)).toBe(false);
      expect(await databaseExists(other.name)).toBe(true);
    } finally {
      await b.close();
      await other.drop();
    }
  });
});
