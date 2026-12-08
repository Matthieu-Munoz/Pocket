// Groups (roadmap §2.2 `groups`). A group can be deleted only when it has no
// lines, archived ones included (docs/design/screens/plan.md § Group editor).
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
  validate,
} from "@/server/api";

const { groups } = schema;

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

export async function createGroup(
  db: Db,
  input: z.input<typeof groupCreateSchema>,
): Promise<Group> {
  const body = validate(groupCreateSchema, input);
  return db.transaction(async (tx) => {
    const sortOrder = body.sortOrder ?? (await nextSortOrder(tx, groups));
    const [row] = await tx
      .insert(groups)
      .values({ ...body, id: body.id ?? newId(), sortOrder })
      .returning();
    if (!row) throw new Error("Insert returned no row");
    return row;
  });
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
