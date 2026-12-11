// Pots (roadmap §2.2 `pots`): money set aside inside a savings account.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  type Id,
  newId,
  type Pot,
  type PotWithBalance,
  potCreateSchema,
  potPatchSchema,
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
import { withPotBalances } from "./balances";
import { type Created, createOnce } from "./create-once";

const { accounts, pots } = schema;

export async function listPots(
  db: Db,
  { archived }: { archived?: boolean },
): Promise<PotWithBalance[]> {
  const rows = await db
    .select()
    .from(pots)
    .where(archivedFilter(pots, archived))
    .orderBy(...listOrder(pots));
  return withPotBalances(db, rows);
}

/** A pot lives in a savings account (409 otherwise); last in that account unless `sortOrder` is given. */
export async function createPotOnce(
  db: Db,
  input: z.input<typeof potCreateSchema>,
): Promise<Created<Pot>> {
  const body = validate(potCreateSchema, input);
  return createOnce({
    id: body.id,
    table: "pots",
    find: (id) =>
      db.query.pots.findFirst({ where: (r, { eq }) => eq(r.id, id) }),
    create: async () => {
      try {
        return await db.transaction(async (tx) => {
          const account = await tx.query.accounts.findFirst({
            columns: { kind: true },
            where: (a, { eq }) => eq(a.id, body.accountId),
          });
          if (!account) throw notFound();
          if (account.kind !== "savings") {
            throw conflict(CONFLICT_MESSAGES.potNeedsSavingsAccount);
          }
          const sortOrder =
            body.sortOrder ??
            (await nextSortOrder(
              tx,
              pots,
              sql`${pots.accountId} = ${body.accountId}`,
            ));
          const [row] = await tx
            .insert(pots)
            .values({ ...body, id: body.id ?? newId(), sortOrder })
            .returning();
          if (!row) throw new Error("Insert returned no row");
          return row;
        });
      } catch (error) {
        if (isForeignKeyViolation(error)) throw notFound();
        throw error;
      }
    },
  });
}

/** createPotOnce without the created flag. */
export async function createPot(
  db: Db,
  input: z.input<typeof potCreateSchema>,
): Promise<Pot> {
  return (await createPotOnce(db, input)).row;
}

export async function patchPot(
  db: Db,
  id: Id,
  input: z.input<typeof potPatchSchema>,
): Promise<Pot> {
  const patch = validate(potPatchSchema, input);
  if (Object.keys(patch).length === 0) {
    const row = await db.query.pots.findFirst({
      where: (p, { eq }) => eq(p.id, id),
    });
    if (!row) throw notFound();
    return row;
  }
  const [row] = await db
    .update(pots)
    .set(patch)
    .where(sql`${pots.id} = ${id}`)
    .returning();
  if (!row) throw notFound();
  return row;
}

/**
 * POST pots/:id/unarchive (Phase 6): _Désarchiver_ in _Comptes archivés_.
 * 404 for an unknown pot; 409 while its account is archived (its account
 * comes back first); a pot not archived is answered as it is.
 */
export async function unarchivePot(db: Db, id: Id): Promise<Pot> {
  return db.transaction(async (tx) => {
    const [found] = await tx
      .select()
      .from(pots)
      .where(sql`${pots.id} = ${id}`)
      .for("update");
    if (!found) throw notFound();
    if (found.archivedAt === null) return found;
    // Key share: the account can't be archived until this write commits.
    const [account] = await tx
      .select({ archivedAt: accounts.archivedAt })
      .from(accounts)
      .where(sql`${accounts.id} = ${found.accountId}`)
      .for("share");
    if (account?.archivedAt != null) {
      // No string of its own in 09-content yet (contract change requested).
      throw conflict(ERROR_MESSAGES.invalid);
    }
    const [row] = await tx
      .update(pots)
      .set({ archivedAt: null })
      .where(sql`${pots.id} = ${id}`)
      .returning();
    if (!row) throw notFound();
    return row;
  });
}

export async function archivePot(db: Db, id: Id): Promise<Pot> {
  const [row] = await db
    .update(pots)
    .set({
      archivedAt: sql`coalesce(${pots.archivedAt}, ${nowIso()}::timestamptz)`,
    })
    .where(sql`${pots.id} = ${id}`)
    .returning();
  if (!row) throw notFound();
  return row;
}
