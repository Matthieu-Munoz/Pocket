// Groups (roadmap §2.2 `groups`). A group can be deleted only when it has no
// lines, archived ones included (docs/design/screens/plan.md § Group editor).
// Archiving a group archives its active lines with it (_Archiver « Sorties » et
// ses 2 lignes ?_), all with the same `archivedAt`, so unarchiving brings back
// exactly those lines and leaves the ones archived earlier archived.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  CONFLICT_MESSAGES,
  type Group,
  groupCreateSchema,
  groupPatchSchema,
  type Id,
  newId,
} from "@pocket/shared";
import type { z } from "zod";
import {
  archivedFilter,
  conflict,
  isForeignKeyViolation,
  listOrder,
  nextSortOrder,
  notFound,
  nowIso,
  validate,
} from "@/server/api";
import { type Created, createOnce } from "./create-once";

const { groups, lines } = schema;

export async function listGroups(
  db: Db,
  { archived }: { archived?: boolean },
): Promise<Group[]> {
  return db
    .select()
    .from(groups)
    .where(archivedFilter(groups, archived))
    .orderBy(...listOrder(groups));
}

export async function createGroupOnce(
  db: Db,
  input: z.input<typeof groupCreateSchema>,
): Promise<Created<Group>> {
  const body = validate(groupCreateSchema, input);
  return createOnce({
    id: body.id,
    table: "groups",
    find: (id) =>
      db.query.groups.findFirst({ where: (r, { eq }) => eq(r.id, id) }),
    create: async () => {
      return db.transaction(async (tx) => {
        const sortOrder = body.sortOrder ?? (await nextSortOrder(tx, groups));
        const [row] = await tx
          .insert(groups)
          .values({ ...body, id: body.id ?? newId(), sortOrder })
          .returning();
        if (!row) throw new Error("Insert returned no row");
        return row;
      });
    },
  });
}

/** createGroupOnce without the created flag. */
export async function createGroup(
  db: Db,
  input: z.input<typeof groupCreateSchema>,
): Promise<Group> {
  return (await createGroupOnce(db, input)).row;
}

export async function patchGroup(
  db: Db,
  id: Id,
  input: z.input<typeof groupPatchSchema>,
): Promise<Group> {
  const patch = validate(groupPatchSchema, input);
  if (Object.keys(patch).length === 0) {
    const row = await db.query.groups.findFirst({
      where: (g, { eq }) => eq(g.id, id),
    });
    if (!row) throw notFound();
    return row;
  }
  const [row] = await db
    .update(groups)
    .set(patch)
    .where(sql`${groups.id} = ${id}`)
    .returning();
  if (!row) throw notFound();
  return row;
}

/** 404 when unknown; 409 _Ce groupe a encore des lignes_ while any line points at it. */
export async function deleteGroup(db: Db, id: Id): Promise<void> {
  const group = await db.query.groups.findFirst({
    columns: { id: true },
    where: (g, { eq }) => eq(g.id, id),
  });
  if (!group) throw notFound();
  const line = await db.query.lines.findFirst({
    columns: { id: true },
    where: (l, { eq }) => eq(l.groupId, id),
  });
  if (line) throw conflict(CONFLICT_MESSAGES.groupHasLines);
  try {
    await db.delete(groups).where(sql`${groups.id} = ${id}`);
  } catch (error) {
    // A line was added to the group since the check (lines.group_id restricts).
    if (isForeignKeyViolation(error)) {
      throw conflict(CONFLICT_MESSAGES.groupHasLines);
    }
    throw error;
  }
}

/**
 * The group and its active lines, at one time. Archiving an archived group
 * keeps the group's time and archives any line made active since at the
 * current time (never backdated: the engine stops planning a line after its
 * archive month).
 */
export async function archiveGroup(db: Db, id: Id): Promise<Group> {
  const now = nowIso();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(groups)
      .set({
        archivedAt: sql`coalesce(${groups.archivedAt}, ${now}::timestamptz)`,
      })
      .where(sql`${groups.id} = ${id}`)
      .returning();
    if (!row) throw notFound();
    await tx
      .update(lines)
      .set({ archivedAt: now })
      .where(sql`${lines.groupId} = ${id} and ${lines.archivedAt} is null`);
    return row;
  });
}

/** The group and the lines archived with it or after it (`archivedAt` ≥ the group's); lines archived before stay archived. */
export async function unarchiveGroup(db: Db, id: Id): Promise<Group> {
  return db.transaction(async (tx) => {
    const group = await tx.query.groups.findFirst({
      where: (g, { eq }) => eq(g.id, id),
    });
    if (!group) throw notFound();
    if (group.archivedAt === null) return group;
    await tx
      .update(lines)
      .set({ archivedAt: null })
      .where(
        sql`${lines.groupId} = ${id} and ${lines.archivedAt} >= (select ${groups.archivedAt} from ${groups} where ${groups.id} = ${id})`,
      );
    const [row] = await tx
      .update(groups)
      .set({ archivedAt: null })
      .where(sql`${groups.id} = ${id}`)
      .returning();
    if (!row) throw notFound();
    return row;
  });
}
