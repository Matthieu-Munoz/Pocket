// Validating and skipping due items (roadmap §2.4 `POST due/validate`,
// `POST due/skip`; phase 3 plan, Decisions: what a validated due item writes,
// skip). `POST sync`'s `due.validate` and `due.skip` come here too.
//
// - _Valider_ logs the occurrence: `source: "due"`, counting for the item's
//   month (always, even paid in the next one), occurrence month the same; an
//   income line logs income, a bill an expense, a savings line a transfer to
//   its pot's account and pot. Idempotent by the client's `transactionId`: a
//   second validate answers the stored row. Early is fine, but the date is
//   never after today (400 `futureDate`).
// - _Pas ce mois-ci_ sets the line's override for the month to 0 (created or
//   replaced) and answers the amount it had before (null: none), for undo.
// - Both refuse a closed month (409, _Novembre est clôturé : ses montants ne
//   changeront pas._), a spending line (400: not a due item) and, before
//   setup's start day, 409 `setupNotStarted`.
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  type DueSkipRequest,
  type DueSkipResponse,
  type DueValidateRequest,
  type DueValidateResponse,
  dueSkipRequestSchema,
  dueValidateRequestSchema,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type Line,
  type MonthKey,
  monthClosedMessage,
  newId,
  SCHEMA_MESSAGES,
  type TransactionType,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import {
  conflict,
  type DbOrTx,
  invalid,
  isForeignKeyViolation,
  notFound,
  nowIso,
  validate,
} from "@/server/api";
import { isMonthClosed } from "./months";
import { requireRules } from "./settings";
import { getTransaction } from "./transactions";

const { lines, lineOverrides, pots, transactions } = schema;

/** The dated line a due item is on, locked against a delete until the write commits. */
async function dueLine(db: DbOrTx, lineId: Id): Promise<Line> {
  const [line] = await db
    .select()
    .from(lines)
    .where(sql`${lines.id} = ${lineId}`)
    .for("key share");
  if (!line) throw notFound();
  // Spending lines have no due date: nothing to validate or skip.
  if (line.kind === "spending") throw invalid(ERROR_MESSAGES.invalid);
  return line;
}

async function refuseClosed(db: DbOrTx, month: MonthKey): Promise<void> {
  if (await isMonthClosed(db, month)) throw conflict(monthClosedMessage(month));
}

const TYPE_OF = {
  income: "income",
  bill: "expense",
  savings: "transfer",
} as const satisfies Record<Exclude<Line["kind"], "spending">, TransactionType>;

/** Where a savings line's money goes: its pot and the pot's account. */
async function destination(
  db: DbOrTx,
  line: Line,
  accountId: Id,
): Promise<{ toAccountId: Id | null; toPotId: Id | null }> {
  if (line.kind !== "savings") return { toAccountId: null, toPotId: null };
  if (line.potId === null) throw invalid(SCHEMA_MESSAGES.savingsWithoutPot);
  const [pot] = await db
    .select({ accountId: pots.accountId })
    .from(pots)
    .where(sql`${pots.id} = ${line.potId}`)
    .for("key share");
  if (!pot) throw notFound();
  if (pot.accountId === accountId) {
    throw invalid(SCHEMA_MESSAGES.transferSameAccount);
  }
  return { toAccountId: pot.accountId, toPotId: line.potId };
}

/**
 * POST due/validate. `created` says whether this call wrote the row (201) or
 * found it (200).
 */
export async function putDueValidation(
  db: DbOrTx,
  input: DueValidateRequest,
  opts: { today: IsoDate; clientOpId?: Id },
): Promise<{ response: DueValidateResponse; created: boolean }> {
  const body = validate(dueValidateRequestSchema, input);
  const id = body.transactionId ?? newId();
  try {
    return await db.transaction(async (tx) => {
      await requireRules(tx);
      const stored = await getTransaction(tx, id);
      if (stored) return { response: { transaction: stored }, created: false };

      const line = await dueLine(tx, body.lineId);
      await refuseClosed(tx, body.month);
      if (body.date > opts.today) {
        throw invalid(VALIDATION_MESSAGES.futureDate);
      }
      const [row] = await tx
        .insert(transactions)
        .values({
          id,
          type: TYPE_OF[line.kind as keyof typeof TYPE_OF],
          amount: body.amount,
          date: body.date,
          countsFor: body.month,
          accountId: body.accountId,
          potId: null,
          ...(await destination(tx, line, body.accountId)),
          lineId: line.id,
          description: null,
          // Pot-paid bills are plain bills until Phase 4.
          paidFromPotId: null,
          beforePocket: false,
          source: "due",
          occurrenceMonth: body.month,
          clientOpId: opts.clientOpId ?? null,
        })
        .onConflictDoNothing({ target: transactions.id })
        .returning();
      // Created by a concurrent identical request: answer that row.
      const transaction = row
        ? { ...row, tags: [] }
        : await getTransaction(tx, id);
      if (!transaction) throw new Error(`Transaction ${id} vanished`);
      return { response: { transaction }, created: row !== undefined };
    });
  } catch (error) {
    // The account doesn't exist (or was deleted meanwhile).
    if (isForeignKeyViolation(error)) throw notFound();
    throw error;
  }
}

/** POST due/validate without the created flag (sync). */
export async function validateDue(
  db: DbOrTx,
  body: DueValidateRequest,
  opts: { today: IsoDate; clientOpId?: Id },
): Promise<DueValidateResponse> {
  return (await putDueValidation(db, body, opts)).response;
}

/** POST due/skip: the month's override set to 0, with the amount it had before. */
export async function skipDue(
  db: DbOrTx,
  input: DueSkipRequest,
  _opts: { today: IsoDate },
): Promise<DueSkipResponse> {
  const body = validate(dueSkipRequestSchema, input);
  return db.transaction(async (tx) => {
    await requireRules(tx);
    await dueLine(tx, body.lineId);
    await refuseClosed(tx, body.month);
    const [before] = await tx
      .select({ amount: lineOverrides.amount })
      .from(lineOverrides)
      .where(
        sql`${lineOverrides.lineId} = ${body.lineId} and ${lineOverrides.month} = ${body.month}`,
      )
      .for("update");
    const [override] = await tx
      .insert(lineOverrides)
      .values({ lineId: body.lineId, month: body.month, amount: 0 })
      .onConflictDoUpdate({
        target: [lineOverrides.lineId, lineOverrides.month],
        set: { amount: 0, updatedAt: nowIso() },
      })
      .returning();
    if (!override) throw new Error("Upsert returned no row");
    return { override, previous: before?.amount ?? null };
  });
}
