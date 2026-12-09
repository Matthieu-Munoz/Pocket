// Lines and their month overrides (roadmap §2.2 `lines`, `line_overrides`;
// docs/design/screens/plan.md § Archive and delete).
//
// Deleting a line keeps its transactions with `lineId: null` (hors plan) and
// drops its overrides (foreign keys: set null and cascade, roadmap §2.5).
// Archiving only sets `archivedAt`; the engine decides which months still
// count it (phase 1 plan, Decisions: archive).
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  ERROR_MESSAGES,
  type Id,
  type Line,
  type LineOverride,
  type LinesListResponse,
  lineCreateSchema,
  lineOverridePutSchema,
  linePatchSchema,
  lineSchema,
  type MonthKey,
  monthKeySchema,
  newId,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import type { z } from "zod";
import {
  archivedFilter,
  type DbOrTx,
  invalid,
  isForeignKeyViolation,
  listOrder,
  nextSortOrder,
  notFound,
  nowIso,
  validate,
} from "@/server/api";
import { type Created, createOnce } from "./create-once";

const { lines, lineOverrides, transactions } = schema;

/** A write pointing at a group, pot or account that doesn't exist: 404. */
async function orNotFound<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isForeignKeyViolation(error)) throw notFound();
    throw error;
  }
}

/**
 * A line's `loanAccountId` names a loan account (hardening plan, Decisions):
 * another kind is a 400; an unknown id stays a 404 (its foreign key), like an
 * unknown pot. Only a given field is checked.
 */
async function checkLoanAccount(
  db: DbOrTx,
  loanAccountId: Id | null | undefined,
): Promise<void> {
  if (!loanAccountId) return;
  const account = await db.query.accounts.findFirst({
    columns: { kind: true },
    where: (a, { eq }) => eq(a.id, loanAccountId),
  });
  if (!account) throw notFound();
  if (account.kind !== "loan") throw invalid(ERROR_MESSAGES.invalid);
}

async function findLine(db: DbOrTx, id: Id): Promise<Line> {
  const row = await db.query.lines.findFirst({
    where: (l, { eq }) => eq(l.id, id),
  });
  if (!row) throw notFound();
  return row;
}

const KIND_RANK: Record<Line["kind"], number> = {
  income: 0,
  bill: 1,
  savings: 2,
  spending: 3,
};

/** plan.md's default order within a group: kind, then due day (none last), then name. */
export function compareDefaultOrder(
  a: Pick<Line, "kind" | "dueDay" | "name">,
  b: Pick<Line, "kind" | "dueDay" | "name">,
): number {
  return (
    KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
    (a.dueDay ?? 32) - (b.dueDay ?? 32) ||
    a.name.localeCompare(b.name, "fr", { sensitivity: "base" })
  );
}

/** The sortOrder a new line takes in its group, making room for it. */
async function defaultPlace(
  tx: DbOrTx,
  groupId: Id,
  line: Pick<Line, "kind" | "dueDay" | "name">,
): Promise<number> {
  const siblings = await tx
    .select()
    .from(lines)
    .where(sql`${lines.groupId} = ${groupId}`)
    .orderBy(...listOrder(lines));
  const next = siblings.find((s) => compareDefaultOrder(line, s) < 0);
  if (!next) {
    return nextSortOrder(tx, lines, sql`${lines.groupId} = ${groupId}`);
  }
  await tx
    .update(lines)
    .set({ sortOrder: sql`${lines.sortOrder} + 1` })
    .where(
      sql`${lines.groupId} = ${groupId} and ${lines.sortOrder} >= ${next.sortOrder}`,
    );
  return next.sortOrder;
}

/** The lines (active, or archived only) in sort order, and the overrides of those lines. */
export async function listLines(
  db: Db,
  { archived }: { archived?: boolean },
): Promise<LinesListResponse> {
  const filter = archivedFilter(lines, archived);
  const rows = await db
    .select()
    .from(lines)
    .where(filter)
    .orderBy(...listOrder(lines));
  const overrides = await db
    .select()
    .from(lineOverrides)
    .where(
      sql`${lineOverrides.lineId} in (select ${lines.id} from ${lines} where ${filter})`,
    )
    .orderBy(lineOverrides.lineId, lineOverrides.month);
  return { lines: rows, overrides };
}

/**
 * Checked with the spec's cross-field rules (400). Without `sortOrder` the
 * line takes the default place in its group (plan.md: income, bills, savings,
 * spending, then due day, then name): before the first line that sorts after
 * it, the lines from there on move down one. The owner can still drag lines
 * anywhere afterwards.
 */
export async function createLineOnce(
  db: Db,
  input: z.input<typeof lineCreateSchema>,
): Promise<Created<Line>> {
  const body = validate(lineCreateSchema, input);
  return createOnce({
    id: body.id,
    table: "lines",
    find: (id) =>
      db.query.lines.findFirst({ where: (r, { eq }) => eq(r.id, id) }),
    create: async () => {
      return orNotFound(() =>
        db.transaction(async (tx) => {
          const group = await tx.query.groups.findFirst({
            columns: { id: true },
            where: (g, { eq }) => eq(g.id, body.groupId),
          });
          if (!group) throw notFound();
          await checkLoanAccount(tx, body.loanAccountId);
          const sortOrder =
            body.sortOrder ?? (await defaultPlace(tx, body.groupId, body));
          const [row] = await tx
            .insert(lines)
            .values({ ...body, id: body.id ?? newId(), sortOrder })
            .returning();
          if (!row) throw new Error("Insert returned no row");
          return row;
        }),
      );
    },
  });
}

/** createLineOnce without the created flag. */
export async function createLine(
  db: Db,
  input: z.input<typeof lineCreateSchema>,
): Promise<Line> {
  return (await createLineOnce(db, input)).row;
}

/**
 * Merges the patch into the stored line and checks the result with
 * `lineSchema` (400 with its first message). A line moved to another group
 * goes last there unless `sortOrder` is given.
 */
export async function patchLine(
  db: Db,
  id: Id,
  input: z.input<typeof linePatchSchema>,
): Promise<Line> {
  const patch = validate(linePatchSchema, input);
  return orNotFound(() =>
    db.transaction(async (tx) => {
      const stored = await findLine(tx, id);
      if (Object.keys(patch).length === 0) return stored;
      validate(lineSchema, { ...stored, ...patch });
      await checkLoanAccount(tx, patch.loanAccountId);
      const set = { ...patch };
      if (
        patch.groupId !== undefined &&
        patch.groupId !== stored.groupId &&
        patch.sortOrder === undefined
      ) {
        set.sortOrder = await nextSortOrder(
          tx,
          lines,
          sql`${lines.groupId} = ${patch.groupId}`,
        );
      }
      // An override means an extra on a weekly line and a replacement on any
      // other: switching to or from weekly would change what each one means,
      // so they go (closed months keep their snapshots).
      if (
        patch.frequency !== undefined &&
        (patch.frequency === "weekly") !== (stored.frequency === "weekly")
      ) {
        await tx
          .delete(lineOverrides)
          .where(sql`${lineOverrides.lineId} = ${id}`);
      }
      const [row] = await tx
        .update(lines)
        .set(set)
        .where(sql`${lines.id} = ${id}`)
        .returning();
      if (!row) throw notFound();
      return row;
    }),
  );
}

/** Its transactions stay, with `lineId: null`; its overrides go. */
export async function deleteLine(db: Db, id: Id): Promise<void> {
  const deleted = await db
    .delete(lines)
    .where(sql`${lines.id} = ${id}`)
    .returning({ id: lines.id });
  if (deleted.length === 0) throw notFound();
}

/** Repeated archiving keeps the first archive time. */
export async function archiveLine(db: Db, id: Id): Promise<Line> {
  const [row] = await db
    .update(lines)
    .set({
      archivedAt: sql`coalesce(${lines.archivedAt}, ${nowIso()}::timestamptz)`,
    })
    .where(sql`${lines.id} = ${id}`)
    .returning();
  if (!row) throw notFound();
  return row;
}

export async function unarchiveLine(db: Db, id: Id): Promise<Line> {
  const [row] = await db
    .update(lines)
    .set({ archivedAt: null })
    .where(sql`${lines.id} = ${id}`)
    .returning();
  if (!row) throw notFound();
  return row;
}

/**
 * Sets the line's amount for one budget month; a second put on the same month
 * replaces it. On a weekly line the amount is an extra on top of the weekly
 * plan, positive or negative; on any other line it replaces the planned
 * amount, so it is 0 (skip the month) or more (plan.md § Month overrides).
 */
export async function putOverride(
  db: Db,
  lineId: Id,
  month: MonthKey,
  amount: number,
): Promise<LineOverride> {
  const m = validate(monthKeySchema, month);
  const body = validate(lineOverridePutSchema, { amount });
  return orNotFound(async () => {
    const line = await findLine(db, lineId);
    if (body.amount < 0 && line.frequency !== "weekly") {
      throw invalid(VALIDATION_MESSAGES.negativeOverride);
    }
    const [row] = await db
      .insert(lineOverrides)
      .values({ lineId, month: m, amount: body.amount })
      .onConflictDoUpdate({
        target: [lineOverrides.lineId, lineOverrides.month],
        set: { amount: body.amount, updatedAt: nowIso() },
      })
      .returning();
    if (!row) throw new Error("Upsert returned no row");
    return row;
  });
}

/** 404 for an unknown line; deleting a month with no override is a no-op. */
export async function deleteOverride(
  db: Db,
  lineId: Id,
  month: MonthKey,
): Promise<void> {
  const m = validate(monthKeySchema, month);
  await findLine(db, lineId);
  await db
    .delete(lineOverrides)
    .where(
      sql`${lineOverrides.lineId} = ${lineId} and ${lineOverrides.month} = ${m}`,
    );
}

/** The line's live transactions (soft-deleted ones don't count), for the delete dialog's _Ses 46 opérations…_. */
export async function countLineTransactions(
  db: Db,
  lineId: Id,
): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(transactions)
    .where(
      sql`${transactions.lineId} = ${lineId} and ${transactions.deletedAt} is null`,
    );
  return Number(row?.n ?? 0);
}
