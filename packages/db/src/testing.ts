// Throwaway databases for integration tests. Each call creates a fresh,
// migrated database in the shared test Postgres (scripts/swarm/test-db.sh),
// so test files and parallel lanes never see each other's rows.
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import type { Db } from "./index";
import * as schema from "./schema";

const DEFAULT_ADMIN_URL = `postgres://pocket:pocket@localhost:${process.env.TEST_DB_PORT ?? "54339"}/postgres`;
const migrationsFolder = fileURLToPath(new URL("../drizzle", import.meta.url));

export function adminUrl(): string {
  return process.env.TEST_DATABASE_ADMIN_URL ?? DEFAULT_ADMIN_URL;
}

export type TestDb = {
  db: Db;
  url: string;
  /** The database's name. */
  name: string;
  /** Closes the connection and keeps the database (to use it as a template). */
  close(): Promise<void>;
  /** Closes the connection and drops the database. */
  drop(): Promise<void>;
};

export type TestDbOptions = {
  /** The database's name; a unique `pocket_test_…` one by default. */
  name?: string;
  /**
   * A copy of this database (Postgres's `create database … template`, which
   * nobody may be connected to), not migrated again.
   */
  template?: string;
};

export async function createTestDb(
  options: TestDbOptions = {},
): Promise<TestDb> {
  const name =
    options.name ??
    `pocket_test_${process.pid}_${randomBytes(4).toString("hex")}`;
  const admin = postgres(adminUrl(), { max: 1, onnotice: () => {} });
  try {
    await admin.unsafe(
      options.template
        ? `create database "${name}" template "${options.template}"`
        : `create database "${name}"`,
    );
  } finally {
    await admin.end();
  }

  const url = new URL(adminUrl());
  url.pathname = `/${name}`;
  // postgres-js connects on the first query: a copy nobody reads opens none.
  const client = postgres(url.toString(), { max: 5, onnotice: () => {} });
  const db = drizzle(client, { schema });
  if (!options.template) {
    try {
      await migrate(db, { migrationsFolder });
    } catch (error) {
      await client.end();
      await dropDatabase(name);
      throw error;
    }
  }

  return {
    db,
    url: url.toString(),
    name,
    async close() {
      await client.end();
    },
    async drop() {
      await client.end();
      await dropDatabase(name);
    },
  };
}

/** Drops every database whose name starts with `prefix`. */
export async function dropTestDbs(prefix: string): Promise<void> {
  const admin = postgres(adminUrl(), { max: 1, onnotice: () => {} });
  try {
    const rows = await admin<{ datname: string }[]>`
      select datname from pg_database
      where starts_with(datname, ${prefix})`;
    for (const { datname } of rows)
      await admin.unsafe(`drop database if exists "${datname}" with (force)`);
  } finally {
    await admin.end();
  }
}

async function dropDatabase(name: string): Promise<void> {
  const admin = postgres(adminUrl(), { max: 1, onnotice: () => {} });
  try {
    await admin.unsafe(`drop database if exists "${name}" with (force)`);
  } finally {
    await admin.end();
  }
}
