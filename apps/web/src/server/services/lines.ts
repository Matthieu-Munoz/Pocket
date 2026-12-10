// Lines and their month overrides (roadmap §2.2 `lines`, `line_overrides`;
// docs/design/screens/plan.md § Archive and delete).
//
// Deleting a line keeps its transactions with `lineId: null` (hors plan) and
// drops its overrides (foreign keys: set null and cascade, roadmap §2.5).
// Archiving only sets `archivedAt`; the engine decides which months still
// count it (phase 1 plan, Decisions: archive). Instalment purchases and
// set-asides (phase 4) create their lines (and a set-aside its pot) in one
// transaction.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  addMonths,
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  type Id,
  type InstalmentRequest,
  type InstalmentResponse,
  instalmentRequestSchema,
  instalmentSchedule,
  type Line,
  type LineCreate,
  type LineOverride,
  type LinesListResponse,
  lineCreateSchema,
  lineOverridePutSchema,
  linePatchSchema,
  lineSchema,
  type MonthKey,
  monthKeySchema,
  newId,
  type Pot,
  type SetAsideResponse,
  setAsideRequestSchema,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import type { z } from "zod";
import {
  archivedFilter,
  conflict,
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

const { lines, lineOverrides, pots, transactions } = schema;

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
      return orNotFound(() => db.transaction((tx) => insertLine(tx, body)));
    },
  });
}

/** Inserts a checked line in its group's default place (or `sortOrder`): 404 for an unknown group. */
async function insertLine(tx: DbOrTx, body: LineCreate): Promise<Line> {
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
}

// ---- instalment purchases and set-asides (phase 4) ----

/**
 * The bill line's amount and the overrides an instalment purchase needs.
 * `count` mode: `ceil(total ÷ count)` each and no override (the schedule
 * plans the last month at the remainder); a split the ceil rule can't honour
 * (2,00 € in 120) is a 400. `payments` mode: the most frequent payment (ties:
 * the first) and one override per month whose payment differs from it, and
 * the last month's too when it differs from the schedule's remainder.
 */
function instalmentPlan(body: InstalmentRequest): {
  amount: number;
  count: number;
  overrides: { month: MonthKey; amount: number }[];
} {
  if (body.payments === undefined) {
    let schedule: number[];
    try {
      schedule = instalmentSchedule(body.total, body.count ?? 0);
    } catch (error) {
      if (error instanceof RangeError) throw invalid(ERROR_MESSAGES.invalid);
      throw error;
    }
    return {
      amount: schedule[0] ?? body.total,
      count: schedule.length,
      overrides: [],
    };
  }
  const payments = body.payments;
  const seen = new Map<number, number>();
  for (const p of payments) seen.set(p, (seen.get(p) ?? 0) + 1);
  let amount = payments[0] ?? body.total;
  for (const p of payments) {
    if ((seen.get(p) ?? 0) > (seen.get(amount) ?? 0)) amount = p;
  }
  const last = payments.length - 1;
  const remainder = body.total - amount * last;
  const overrides = payments.flatMap((p, i) =>
    p !== amount || (i === last && p !== remainder)
      ? [{ month: addMonths(body.firstMonth, i), amount: p }]
      : [],
  );
  return { amount, count: payments.length, overrides };
}

async function overridesOf(db: DbOrTx, lineId: Id): Promise<LineOverride[]> {
  return db
    .select()
    .from(lineOverrides)
    .where(sql`${lineOverrides.lineId} = ${lineId}`)
    .orderBy(lineOverrides.month);
}

/**
 * POST lines/instalment: the bill line (automatic, from `firstMonth` to its
 * last payment) and its overrides, in one transaction. Idempotent by `id`:
 * `created` says whether this call wrote it (201) or found it (200).
 */
export async function createInstalmentOnce(
  db: Db,
  input: z.input<typeof instalmentRequestSchema>,
): Promise<{ response: InstalmentResponse; created: boolean }> {
  const body = validate(instalmentRequestSchema, input);
  const plan = instalmentPlan(body);
  const line = validate(lineCreateSchema, {
    id: body.id,
    groupId: body.groupId,
    name: body.name,
    kind: "bill",
    amount: plan.amount,
    frequency: "monthly",
    anchorMonth: body.firstMonth,
    dueDay: body.dueDay,
    startMonth: body.firstMonth,
    endMonth: addMonths(body.firstMonth, plan.count - 1),
    automatic: true,
    defaultAccountId: body.accountId,
    instalmentTotal: body.total,
    instalmentCount: plan.count,
  });
  const { row, created } = await createOnce({
    id: body.id,
    table: "lines",
    find: async (id) => {
      const stored = await db.query.lines.findFirst({
        where: (r, { eq }) => eq(r.id, id),
      });
      return stored
        ? { line: stored, overrides: await overridesOf(db, id) }
        : undefined;
    },
    create: () =>
      orNotFound(() =>
        db.transaction(async (tx) => {
          const stored = await insertLine(tx, line);
          if (plan.overrides.length > 0) {
            await tx
              .insert(lineOverrides)
              .values(plan.overrides.map((o) => ({ lineId: stored.id, ...o })));
          }
          return { line: stored, overrides: await overridesOf(tx, stored.id) };
        }),
      ),
  });
  return { response: row, created };
}

/** createInstalmentOnce without the created flag. */
export async function createInstalment(
  db: Db,
  input: z.input<typeof instalmentRequestSchema>,
): Promise<InstalmentResponse> {
  return (await createInstalmentOnce(db, input)).response;
}

/**
 * The set-aside stored under the request's `billId`: its bill, the pot the
 * bill is paid from, and the savings line (`savingsLineId`, else the latest
 * one feeding the pot). Undefined when no line has that id; a 404 when the
 * set-aside it made is no longer whole (its pot or savings line deleted).
 */
async function findSetAside(
  db: DbOrTx,
  billId: Id,
  savingsLineId: Id | undefined,
): Promise<SetAsideResponse | undefined> {
  const bill = await db.query.lines.findFirst({
    where: (l, { eq }) => eq(l.id, billId),
  });
  if (!bill) return undefined;
  const potId = bill.paidFromPotId;
  if (potId === null) throw notFound();
  const pot = await db.query.pots.findFirst({
    where: (p, { eq }) => eq(p.id, potId),
  });
  const savings = await db.query.lines.findFirst({
    where: (l, { and, eq }) =>
      savingsLineId
        ? eq(l.id, savingsLineId)
        : and(eq(l.potId, potId), eq(l.kind, "savings")),
    orderBy: (l, { desc }) => [desc(l.createdAt)],
  });
  if (!pot || !savings) throw notFound();
  return { bill, savings, pot };
}

/**
 * POST lines/set-aside, all or nothing in one transaction: the pot (the
 * given one, or a new one in a savings account: 409 otherwise) with its
 * target set to the bill's next occurrence; the bill line, automatic, paid
 * from the pot; the savings line feeding the pot (named after it), from
 * `fromMonth`, not automatic; and `replacesLineId` archived (`archiveLine`,
 * as its route does). An unknown pot, group, account or line is a 404.
 *
 * Idempotent by `billId`, like an instalment by `id`: the same ids again
 * (even with another body) return the stored set-aside and write nothing;
 * `created` says whether this call wrote it (201) or found it (200).
 */
export async function createSetAsideOnce(
  db: Db,
  input: z.input<typeof setAsideRequestSchema>,
): Promise<{ response: SetAsideResponse; created: boolean }> {
  const body = validate(setAsideRequestSchema, input);
  const target = { targetAmount: body.billAmount, targetMonth: body.billMonth };
  const { row, created } = await createOnce({
    id: body.billId,
    // A replay racing the first write loses on the new pot or the lines.
    table: ["lines", "pots"],
    find: (billId) => findSetAside(db, billId, body.savingsLineId),
    create: () =>
      orNotFound(() =>
        db.transaction(async (tx) => {
          let pot: Pot;
          if ("potId" in body.pot) {
            const potId = body.pot.potId;
            const [found] = await tx
              .select()
              .from(pots)
              .where(sql`${pots.id} = ${potId}`)
              .for("no key update");
            if (!found) throw notFound();
            if (found.archivedAt !== null) {
              throw invalid(ERROR_MESSAGES.invalid);
            }
            const [updated] = await tx
              .update(pots)
              .set(target)
              .where(sql`${pots.id} = ${potId}`)
              .returning();
            if (!updated) throw notFound();
            pot = updated;
          } else {
            const fresh = body.pot.newPot;
            const account = await tx.query.accounts.findFirst({
              columns: { kind: true },
              where: (a, { eq }) => eq(a.id, fresh.accountId),
            });
            if (!account) throw notFound();
            if (account.kind !== "savings") {
              throw conflict(CONFLICT_MESSAGES.potNeedsSavingsAccount);
            }
            const sortOrder =
              fresh.sortOrder ??
              (await nextSortOrder(
                tx,
                pots,
                sql`${pots.accountId} = ${fresh.accountId}`,
              ));
            const [inserted] = await tx
              .insert(pots)
              .values({
                ...fresh,
                ...target,
                id: fresh.id ?? newId(),
                sortOrder,
              })
              .returning();
            if (!inserted) throw new Error("Insert returned no row");
            pot = inserted;
          }

          const bill = await insertLine(
            tx,
            validate(lineCreateSchema, {
              id: body.billId,
              groupId: body.billGroupId,
              name: body.billName,
              kind: "bill",
              amount: body.billAmount,
              frequency: body.frequency,
              anchorMonth: body.billMonth,
              dueDay: body.billDueDay,
              // Like the example's Assurance auto: counted from the first
              // saving (the earlier of the two months; MonthKeys sort as
              // strings).
              startMonth: [body.fromMonth, body.billMonth].sort()[0],
              automatic: true,
              defaultAccountId: body.accountId,
              paidFromPotId: pot.id,
            }),
          );
          const savings = await insertLine(
            tx,
            validate(lineCreateSchema, {
              id: body.savingsLineId,
              groupId: body.savingsGroupId,
              name: pot.name,
              kind: "savings",
              amount: body.monthlyAmount,
              frequency: "monthly",
              anchorMonth: body.fromMonth,
              dueDay: body.savingsDueDay,
              startMonth: body.fromMonth,
              automatic: false,
              defaultAccountId: body.accountId,
              potId: pot.id,
            }),
          );
          // The bill's own line: archived with the set-aside or not at all,
          // so the bill is never planned twice.
          if (body.replacesLineId) await archiveLine(tx, body.replacesLineId);
          // Read back as a replay will (a savings line placed in the bill's
          // group may have moved it down).
          return (
            (await findSetAside(tx, bill.id, savings.id)) ?? {
              bill,
              savings,
              pot,
            }
          );
        }),
      ),
  });
  return { response: row, created };
}

/** createSetAsideOnce without the created flag. */
export async function createSetAside(
  db: Db,
  input: z.input<typeof setAsideRequestSchema>,
): Promise<SetAsideResponse> {
  return (await createSetAsideOnce(db, input)).response;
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
      // Only a weekly line has a day: one moved away from weekly loses it,
      // as it loses its overrides below, unless the patch names a day (then
      // the merged check refuses it).
      const set = { ...patch };
      const frequency = patch.frequency ?? stored.frequency;
      if (
        frequency !== "weekly" &&
        patch.weekDay === undefined &&
        stored.weekDay !== null
      ) {
        set.weekDay = null;
      }
      validate(lineSchema, { ...stored, ...set });
      await checkLoanAccount(tx, patch.loanAccountId);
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
export async function archiveLine(db: DbOrTx, id: Id): Promise<Line> {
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
