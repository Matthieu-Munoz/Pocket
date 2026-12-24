// The console's recovery (deploy/admin/recover.sql, run by activate.sh
// --recover) ends every administrator session, one a sign-in is opening at
// that moment included.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const RECOVER = readFileSync(
  fileURLToPath(
    new URL("../../../../deploy/admin/recover.sql", import.meta.url),
  ),
  "utf8",
);

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});

const count = async (table: string) => {
  const [row] = await t.db.execute<{ n: number }>(
    sql.raw(`select count(*)::int as n from admin.${table}`),
  );
  return row?.n;
};

async function untilWaiting() {
  for (let i = 0; i < 300; i++) {
    const [row] = await t.db.execute<{ n: number }>(
      sql`select count(*)::int as n from pg_stat_activity
        where datname = current_database() and wait_event_type = 'Lock'`,
    );
    if ((row?.n ?? 0) > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("the recovery never waited for the sign-in");
}

describe("deploy/admin/recover.sql", () => {
  it("leaves no passkey and no session, a sign-in in progress included", async () => {
    await t.db.execute(
      sql`insert into admin.credentials(id, key_bytes, counter) values ('key', '\\x00', 0)`,
    );
    await t.db.execute(
      sql`insert into admin.sessions(digest, subject) values ('earlier', 'owner')`,
    );
    let recovery: Promise<unknown> | undefined;
    // A sign-in as the console does it: its passkey's row locked, its session
    // written, not yet committed.
    await t.db.transaction(async (tx) => {
      await tx.execute(
        sql`select id from admin.credentials where id = 'key' for update`,
      );
      await tx.execute(
        sql`insert into admin.sessions(digest, subject) values ('in-progress', 'owner')`,
      );
      recovery = t.db.execute(sql.raw(RECOVER)).then(() => {});
      await untilWaiting();
    });
    await recovery;
    expect(await count("credentials")).toBe(0);
    expect(await count("sessions")).toBe(0);
    expect(await count("audit")).toBe(1);
  });
});
