// Groups (plan Task A4).
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { type Group, type MonthKey, newId } from "@pocket/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createGroup, deleteGroup, listGroups, patchGroup } from "./groups";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await t.db.execute(sql`delete from ${schema.lines}`);
  await t.db.execute(sql`delete from ${schema.groups}`);
});

const logement = {
  name: "Logement",
  icon: "cottage",
  color: "ardoise",
} as const;
const courses = {
  name: "Courses",
  icon: "shopping_cart",
  color: "menthe",
} as const;

async function addLine(group: Group, archived = false) {
  await t.db.insert(schema.lines).values({
    groupId: group.id,
    name: "Loyer",
    kind: "bill",
    amount: 80_000,
    frequency: "monthly",
    dueDay: 5,
    startMonth: "2026-01" as MonthKey,
    archivedAt: archived ? new Date().toISOString() : null,
  });
}

describe("groups", () => {
  it("create goes last; list in sort order", async () => {
    const a = await createGroup(t.db, logement);
    const b = await createGroup(t.db, courses);
    expect(a).toMatchObject({ ...logement, sortOrder: 0, archivedAt: null });
    expect(b.sortOrder).toBe(1);
    expect((await listGroups(t.db, {})).map((g) => g.name)).toEqual([
      "Logement",
      "Courses",
    ]);

    await patchGroup(t.db, b.id, { sortOrder: 0 });
    await patchGroup(t.db, a.id, { sortOrder: 1 });
    expect((await listGroups(t.db, {})).map((g) => g.name)).toEqual([
      "Courses",
      "Logement",
    ]);
  });

  it("patch name, icon and color", async () => {
    const g = await createGroup(t.db, logement);
    const patched = await patchGroup(t.db, g.id, {
      name: "Maison",
      icon: "home",
      color: "lagon",
    });
    expect(patched).toMatchObject({
      id: g.id,
      name: "Maison",
      icon: "home",
      color: "lagon",
      sortOrder: 0,
    });
    expect(await listGroups(t.db, {})).toEqual([patched]);
  });

  it("an invalid color: 400 invalid", async () => {
    await expect(
      createGroup(t.db, { ...logement, color: "rouge" as never }),
    ).rejects.toMatchObject({ status: 400, code: "invalid" });
  });

  it("deleting an empty group: gone", async () => {
    const g = await createGroup(t.db, logement);
    await deleteGroup(t.db, g.id);
    expect(await listGroups(t.db, {})).toEqual([]);
    expect(await listGroups(t.db, { archived: true })).toEqual([]);
  });

  it("deleting a group with a line, archived or not: 409 Ce groupe a encore des lignes", async () => {
    const active = await createGroup(t.db, logement);
    await addLine(active);
    const archived = await createGroup(t.db, courses);
    await addLine(archived, true);
    for (const g of [active, archived]) {
      await expect(deleteGroup(t.db, g.id)).rejects.toMatchObject({
        status: 409,
        code: "conflict",
        message: "Ce groupe a encore des lignes",
      });
    }
    expect(await listGroups(t.db, {})).toHaveLength(2);
  });

  it("unknown id: 404", async () => {
    await expect(deleteGroup(t.db, newId())).rejects.toMatchObject({
      status: 404,
      code: "not_found",
    });
    await expect(
      patchGroup(t.db, newId(), { name: "X" }),
    ).rejects.toMatchObject({ status: 404 });
  });
});
