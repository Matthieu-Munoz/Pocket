// Groups (plan Task A4).
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { type Group, type Id, type MonthKey, newId } from "@pocket/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  archiveGroup,
  createGroup,
  deleteGroup,
  listGroups,
  patchGroup,
  unarchiveGroup,
} from "./groups";
import { unarchiveLine } from "./lines";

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
  const [row] = await t.db
    .insert(schema.lines)
    .values({
      groupId: group.id,
      name: "Loyer",
      kind: "bill",
      amount: 80_000,
      frequency: "monthly",
      dueDay: 5,
      startMonth: "2026-01" as MonthKey,
      archivedAt: archived ? "2026-11-02T09:00:00.000Z" : null,
    })
    .returning();
  if (!row) throw new Error("no line");
  return row;
}

async function lineArchivedAt(id: Id) {
  const row = await t.db.query.lines.findFirst({
    where: (l, { eq }) => eq(l.id, id),
  });
  return row?.archivedAt;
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

describe("archive a group", () => {
  it("archives the group and its active lines; a line archived before keeps its date", async () => {
    const sorties = await createGroup(t.db, courses);
    const a = await addLine(sorties);
    const b = await addLine(sorties);
    const old = await addLine(sorties, true);
    const other = await createGroup(t.db, logement);
    const untouched = await addLine(other);

    const archived = await archiveGroup(t.db, sorties.id);
    expect(archived.archivedAt).toEqual(expect.any(String));
    expect(await lineArchivedAt(a.id)).toBe(archived.archivedAt);
    expect(await lineArchivedAt(b.id)).toBe(archived.archivedAt);
    expect(await lineArchivedAt(old.id)).toBe("2026-11-02T09:00:00.000Z");
    expect(await lineArchivedAt(untouched.id)).toBeNull();
    expect((await listGroups(t.db, {})).map((g) => g.id)).toEqual([other.id]);
    expect(
      (await listGroups(t.db, { archived: true })).map((g) => g.id),
    ).toEqual([sorties.id]);

    // Archiving again keeps the first archive time.
    const again = await archiveGroup(t.db, sorties.id);
    expect(again.archivedAt).toBe(archived.archivedAt);
  });

  it("archiving an archived group archives a line made active since at the current time, and unarchive brings it back", async () => {
    const sorties = await createGroup(t.db, courses);
    const a = await addLine(sorties);
    const first = await archiveGroup(t.db, sorties.id);
    await unarchiveLine(t.db, a.id);
    await new Promise((r) => setTimeout(r, 5));

    const again = await archiveGroup(t.db, sorties.id);
    expect(again.archivedAt).toBe(first.archivedAt);
    const lineTime = await lineArchivedAt(a.id);
    expect(lineTime).not.toBeNull();
    expect(Date.parse(lineTime ?? "")).toBeGreaterThan(
      Date.parse(first.archivedAt ?? ""),
    );

    await unarchiveGroup(t.db, sorties.id);
    expect(await lineArchivedAt(a.id)).toBeNull();
  });

  it("unarchive brings back the group and the lines archived with it, not the older ones", async () => {
    const sorties = await createGroup(t.db, courses);
    const a = await addLine(sorties);
    const old = await addLine(sorties, true);
    await archiveGroup(t.db, sorties.id);

    const back = await unarchiveGroup(t.db, sorties.id);
    expect(back.archivedAt).toBeNull();
    expect(await lineArchivedAt(a.id)).toBeNull();
    expect(await lineArchivedAt(old.id)).toBe("2026-11-02T09:00:00.000Z");
    expect(await listGroups(t.db, { archived: true })).toEqual([]);
  });

  it("unknown id: 404", async () => {
    await expect(archiveGroup(t.db, newId())).rejects.toMatchObject({
      status: 404,
    });
    await expect(unarchiveGroup(t.db, newId())).rejects.toMatchObject({
      status: 404,
    });
  });
});
