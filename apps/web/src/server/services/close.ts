// The month close (Phase 5 plan, Decisions: months close in order, what the
// close writes, late changes, reopen; docs/design/screens/month-close.md
// § Data). The only code that writes a close's effects.
//
// - Months close in order from the first budget month: `closeFirst` is the
//   earliest earlier month with no live close, and closing past it is a 409
//   (_Clôture d’abord [mois]._). Today's month or a later one can't be closed
//   (409, _[Mois] se termine le [date]._); before the first month, 404.
// - `POST close` writes, in one database transaction: an override 0 for every
//   due item still unresolved (skipped for real), the snapshot, one
//   `rollover` carry per rollover line with a carry, the leftover (minus a
//   done transfer of a previous close: _Déjà mis dans la poche_) sent to a
//   pot (`leftoverToPot`), covered from one (`coverFromPot`, what the pot
//   has; the rest kept as a negative `leftover` carry) or kept (`leftover`),
//   and archives a loan paid off by the month's end with its lines, and an
//   instalment line ended by the month. What it skipped and archived is kept
//   on the close (`effects`) for a reopen. A second `POST` on a closed month
//   answers the stored close.
// - `POST reopen`: the latest live close only (409 _Rouvre d’abord [mois]._
//   otherwise). Its carries and every late-change carry from the month go,
//   its undone leftover transfer is soft-deleted (a done one stays), its
//   skips and archives are undone, and its closed-month edit log is emptied
//   (Phase 6).
// - Late changes (`carryLateChanges`): the transactions, due and transfers
//   services call it inside every write that touches a closed month. Each
//   closed month keeps one `lateChange` carry into today's month: its whole
//   late change less what it already carried into earlier months; 0 deletes
//   it. The stored snapshot never changes.
// - Locks: close and reopen take one advisory lock, so they run one at a
//   time and a retry sees the first one's close; then the chosen pot, then
//   the month's close row. Late changes lock the closed months' rows, in
//   month order, so two writes into one closed month carry in turn.
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type CarriedEntry,
  type Cents,
  type CloseEffects,
  type ClosePreview,
  type CloseRequest,
  type CloseResponse,
  closeFirstText,
  closePreview,
  closeRequestSchema,
  closeSnapshot,
  dayOrdinal,
  EMPTY_CLOSE_EFFECTS,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type LeftoverChoice,
  liveClose,
  loanRemaining,
  type MonthClose,
  type MonthInput,
  type MonthKey,
  type MonthStartRule,
  monthName,
  newId,
  type PendingTransfer,
  parseIsoDate,
  parseMonthKey,
  type ReopenResponse,
  reopenFirstText,
  type Timestamp,
} from "@pocket/shared";
import {
  conflict,
  type DbOrTx,
  invalid,
  listOrder,
  notFound,
  nowIso,
  validate,
} from "@/server/api";
import { ensureAutomaticLogged } from "./automatic";
import { deleteClosedMonthEdits } from "./closed-month-edits";
import { firstBudgetMonth, legacyClose, loadWithRules } from "./months";
import { requireRules } from "./settings";
import { availableIn, lockPots } from "./transactions";
import { potOverdrawnMessage } from "./transfers";

const {
  accounts,
  carriedEntries,
  lineOverrides,
  lines,
  monthCloses,
  pendingTransfers,
  transactions,
} = schema;

type SQL = ReturnType<typeof sql>;

/** `(a, b, c)` for an `in` clause. */
const list = (values: readonly unknown[]): SQL =>
  sql`(${sql.join(
    values.map((v) => sql`${v}`),
    sql`, `,
  )})`;

/** Close and reopen run one at a time (transaction-scoped). */
async function lockCloses(tx: DbOrTx): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext('pocket.month_closes'))`,
  );
}

function capitalized(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** _Décembre se termine le 4 janvier._ (09-content § Month close). */
export function monthNotOverText(
  month: MonthKey,
  rules: MonthStartRule[],
): string {
  const [, m] = parseMonthKey(month);
  const [, endMonth, day] = parseIsoDate(budgetMonthRange(month, rules).end);
  const date = `${dayOrdinal(day)} ${monthName(endMonth, "long")}`;
  return `${capitalized(monthName(m, "long"))} se termine le ${date}.`;
}

/**
 * The month to close before `month` (null: none). 404 before the first
 * month; 409 for today's month or a later one.
 */
function closeFirstOf(
  rules: MonthStartRule[],
  closes: MonthClose[],
  month: MonthKey,
  today: IsoDate,
): MonthKey | null {
  const first = firstBudgetMonth(rules);
  if (month < first) throw notFound();
  if (month >= budgetMonthOf(today, rules)) {
    throw conflict(monthNotOverText(month, rules));
  }
  for (let m = first; m < month; m = addMonths(m, 1)) {
    if (!liveClose(closes, m)) return m;
  }
  return null;
}

/** GET months/:month/close: the snapshot the close would store, step 1's due items, the month to close first. */
export async function getClosePreview(
  db: DbOrTx,
  month: MonthKey,
  today: IsoDate,
): Promise<ClosePreview> {
  // Automatic entries due by today first, as Home counts them.
  await ensureAutomaticLogged(db, today);
  return db.transaction(
    async (tx) => {
      const rules = await requireRules(tx);
      const input = await loadWithRules(tx, rules, month, today);
      const closeFirst = closeFirstOf(rules, input.closes, month, today);
      return { ...closePreview(input, []), closeFirst };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/** The month's close row, locked. */
async function lockCloseRow(
  tx: DbOrTx,
  month: MonthKey,
): Promise<MonthClose | undefined> {
  const [row] = await tx
    .select()
    .from(monthCloses)
    .where(sql`${monthCloses.month} = ${month}`)
    .for("update");
  return row && legacyClose(row);
}

/** What a close answers: its leftover transfer and its carries into the next month. */
async function closeResponse(
  tx: DbOrTx,
  close: MonthClose,
): Promise<CloseResponse> {
  const [pendingTransfer] = await tx
    .select()
    .from(pendingTransfers)
    .where(
      sql`${pendingTransfers.sourceMonth} = ${close.month} and ${pendingTransfers.kind} in ('leftoverToPot', 'coverFromPot') and ${pendingTransfers.deletedAt} is null and ${pendingTransfers.createdAt} >= ${close.closedAt}::timestamptz`,
    )
    .orderBy(sql`${pendingTransfers.createdAt} desc`)
    .limit(1);
  const carried = await tx
    .select()
    .from(carriedEntries)
    .where(
      sql`${carriedEntries.fromMonth} = ${close.month} and ${carriedEntries.reason} in ('rollover', 'leftover')`,
    )
    .orderBy(carriedEntries.reason, carriedEntries.id);
  return { close, pendingTransfer: pendingTransfer ?? null, carried };
}

/** Where a leftover goes from or comes back to: the settings' account, else the first current account. */
async function defaultAccountId(tx: DbOrTx): Promise<Id> {
  const settings = await tx.query.settings.findFirst();
  if (settings?.defaultAccountId) return settings.defaultAccountId;
  const [current] = await tx
    .select({ id: accounts.id })
    .from(accounts)
    .where(sql`${accounts.kind} = 'current' and ${accounts.archivedAt} is null`)
    .orderBy(...listOrder(accounts))
    .limit(1);
  if (!current) throw invalid(ERROR_MESSAGES.invalid);
  return current.id;
}

/** The loan accounts paid off by the month's end and the instalment lines it ends, not archived yet. */
async function endedBy(
  tx: DbOrTx,
  input: MonthInput,
): Promise<{ lineIds: Id[]; accountIds: Id[] }> {
  const loans = input.accounts.filter(
    (a) => a.kind === "loan" && a.archivedAt === null,
  );
  const lineIds = new Set<Id>(
    input.lines
      .filter(
        (l) =>
          l.archivedAt === null &&
          l.instalmentCount !== null &&
          l.endMonth !== null &&
          l.endMonth <= input.month,
      )
      .map((l) => l.id),
  );
  const accountIds: Id[] = [];
  if (loans.length > 0) {
    const loanIds = loans.map((a) => a.id);
    const loanLines = input.lines.filter(
      (l) => l.loanAccountId !== null && loanIds.includes(l.loanAccountId),
    );
    const lineClause =
      loanLines.length > 0
        ? sql`${transactions.lineId} in ${list(loanLines.map((l) => l.id))} or `
        : sql``;
    const rows = await tx
      .select()
      .from(transactions)
      .where(
        sql`${transactions.deletedAt} is null and ${transactions.date} <= ${input.range.end} and (${lineClause}(${transactions.type} = 'adjustment' and ${transactions.accountId} in ${list(loanIds)}))`,
      );
    // Tags don't move money.
    const txs = rows.map((r) => ({ ...r, tags: [] }));
    for (const loan of loans) {
      if (loanRemaining(loan, txs, input.lines) > 0) continue;
      accountIds.push(loan.id);
      for (const l of loanLines) {
        if (l.loanAccountId === loan.id && l.archivedAt === null) {
          lineIds.add(l.id);
        }
      }
    }
  }
  return { lineIds: [...lineIds].sort(), accountIds: accountIds.sort() };
}

/**
 * The leftover still to choose for (a done transfer of a previous close
 * subtracted), written as the choice says: to a pot, covered from one (what
 * it has, the rest kept), or kept for the next month. 0: nothing.
 */
async function writeLeftover(
  tx: DbOrTx,
  month: MonthKey,
  remaining: Cents,
  choice: LeftoverChoice | null,
  at: Timestamp,
): Promise<void> {
  if (remaining === 0 || choice === null) return;
  const next = addMonths(month, 1);
  const keep = (amount: Cents) =>
    tx.insert(carriedEntries).values({
      id: newId(),
      intoMonth: next,
      amount,
      reason: "leftover",
      fromMonth: month,
      lineId: null,
      createdAt: at,
      updatedAt: at,
    });
  if (choice.kind === "carry") {
    await keep(remaining);
    return;
  }
  const pot = (await lockPots(tx, [choice.potId])).get(choice.potId);
  if (!pot || pot.archivedAt !== null) throw notFound();
  const accountId = await defaultAccountId(tx);
  const transfer = {
    id: newId(),
    sourceTransactionId: null,
    sourceMonth: month,
    doneAt: null,
    transferTransactionId: null,
    deletedAt: null,
    createdAt: at,
    updatedAt: at,
  } satisfies Partial<PendingTransfer>;
  if (remaining > 0) {
    await tx.insert(pendingTransfers).values({
      ...transfer,
      kind: "leftoverToPot",
      fromAccountId: accountId,
      fromPotId: null,
      toAccountId: pot.accountId,
      toPotId: pot.id,
      amount: remaining,
    });
    return;
  }
  // A pot covers what it has; the rest is kept for the next month.
  const available = await availableIn(tx, pot);
  const cover = Math.min(-remaining, available);
  if (cover <= 0) throw invalid(potOverdrawnMessage(pot.name, available));
  await tx.insert(pendingTransfers).values({
    ...transfer,
    kind: "coverFromPot",
    fromAccountId: pot.accountId,
    fromPotId: pot.id,
    toAccountId: accountId,
    toPotId: null,
    amount: cover,
  });
  if (cover < -remaining) await keep(remaining + cover);
}

/** POST months/:month/close. A month already closed answers its close. */
export async function closeMonth(
  db: DbOrTx,
  month: MonthKey,
  input: CloseRequest,
  today: IsoDate,
): Promise<CloseResponse> {
  const body = validate(closeRequestSchema, input);
  await ensureAutomaticLogged(db, today);
  return db.transaction(async (tx) => {
    await lockCloses(tx);
    const rules = await requireRules(tx);
    // The chosen pot before the close row, as a pot payment locks its pot
    // before the closed month it writes into.
    if (body.leftoverChoice?.kind === "pot") {
      await lockPots(tx, [body.leftoverChoice.potId]);
    }
    const existing = await lockCloseRow(tx, month);
    if (existing && existing.reopenedAt === null) {
      return closeResponse(tx, existing);
    }
    const data = await loadWithRules(tx, rules, month, today);
    const first = closeFirstOf(rules, data.closes, month, today);
    if (first !== null) throw conflict(closeFirstText(first));

    const preview = closePreview(data, []);
    const snapshot = closeSnapshot(preview);
    const remaining = preview.leftover - (preview.alreadySent?.amount ?? 0);
    const choice = remaining === 0 ? null : body.leftoverChoice;
    if (remaining !== 0 && choice === null) {
      throw invalid(ERROR_MESSAGES.invalid);
    }
    const at = nowIso();

    // 1. Due items still unresolved: skipped for real.
    const skippedLineIds = [
      ...new Set(preview.unresolved.map((d) => d.lineId)),
    ].sort();
    // The user's own overrides a skip replaces, so the reopen gives them back.
    const replacedOverrides =
      skippedLineIds.length === 0
        ? []
        : (
            await tx
              .select({
                lineId: lineOverrides.lineId,
                amount: lineOverrides.amount,
              })
              .from(lineOverrides)
              .where(
                sql`${lineOverrides.month} = ${month} and ${lineOverrides.lineId} in ${list(skippedLineIds)}`,
              )
              .orderBy(lineOverrides.lineId)
          ).filter((o) => o.amount !== 0);
    for (const lineId of skippedLineIds) {
      await tx
        .insert(lineOverrides)
        .values({ lineId, month, amount: 0 })
        .onConflictDoUpdate({
          target: [lineOverrides.lineId, lineOverrides.month],
          set: { amount: 0, updatedAt: at },
        });
    }
    // 3. Rollover carries into the next month.
    const rollovers = snapshot.lines.filter((l) => l.rolloverCarry !== 0);
    if (rollovers.length > 0) {
      await tx.insert(carriedEntries).values(
        rollovers.map((l) => ({
          id: newId(),
          intoMonth: addMonths(month, 1),
          amount: l.rolloverCarry,
          reason: "rollover" as const,
          fromMonth: month,
          lineId: l.lineId,
          createdAt: at,
          updatedAt: at,
        })),
      );
    }
    // 4. The leftover.
    await writeLeftover(tx, month, remaining, choice, at);
    // 5. What ended.
    const ended = await endedBy(tx, data);
    if (ended.lineIds.length > 0) {
      await tx
        .update(lines)
        .set({ archivedAt: at })
        .where(sql`${lines.id} in ${list(ended.lineIds)}`);
    }
    if (ended.accountIds.length > 0) {
      await tx
        .update(accounts)
        .set({ archivedAt: at })
        .where(sql`${accounts.id} in ${list(ended.accountIds)}`);
    }
    const effects: CloseEffects = {
      skippedLineIds,
      replacedOverrides,
      archivedLineIds: ended.lineIds,
      archivedAccountIds: ended.accountIds,
    };

    // 2. The snapshot, on the month's row (a reopened month's row is reused).
    const values = {
      closedAt: at,
      reopenedAt: null,
      leftoverChoice: choice,
      snapshot,
      effects,
      updatedAt: at,
    };
    const [close] = existing
      ? await tx
          .update(monthCloses)
          .set(values)
          .where(sql`${monthCloses.id} = ${existing.id}`)
          .returning()
      : await tx
          .insert(monthCloses)
          .values({ id: newId(), month, createdAt: at, ...values })
          .returning();
    if (!close) throw new Error(`No close for ${month}`);
    return closeResponse(tx, legacyClose(close));
  });
}

/** POST months/:month/reopen. A month already reopened answers its close. */
export async function reopenMonth(
  db: DbOrTx,
  month: MonthKey,
  _today: IsoDate,
): Promise<ReopenResponse> {
  return db.transaction(async (tx) => {
    await lockCloses(tx);
    await requireRules(tx);
    const row = await lockCloseRow(tx, month);
    if (!row) throw notFound();
    if (row.reopenedAt !== null) return { close: row };
    const [latest] = await tx
      .select({ month: monthCloses.month })
      .from(monthCloses)
      .where(sql`${monthCloses.reopenedAt} is null`)
      .orderBy(sql`${monthCloses.month} desc`)
      .limit(1);
    if (latest && latest.month !== month) {
      throw conflict(reopenFirstText(latest.month));
    }
    const at = nowIso();
    // Its edit log: the next close starts a new snapshot (Phase 6).
    await deleteClosedMonthEdits(tx, month);
    // Its carries and late changes all went into open months.
    await tx
      .delete(carriedEntries)
      .where(sql`${carriedEntries.fromMonth} = ${month}`);
    // Its leftover transfer, unless done.
    await tx
      .update(pendingTransfers)
      .set({ deletedAt: at })
      .where(
        sql`${pendingTransfers.sourceMonth} = ${month} and ${pendingTransfers.kind} in ('leftoverToPot', 'coverFromPot') and ${pendingTransfers.doneAt} is null and ${pendingTransfers.deletedAt} is null`,
      );
    const effects = row.effects;
    // The overrides the close replaced get their amount back; the ones it
    // created go.
    for (const o of effects.replacedOverrides ?? []) {
      await tx
        .update(lineOverrides)
        .set({ amount: o.amount, updatedAt: at })
        .where(
          sql`${lineOverrides.month} = ${month} and ${lineOverrides.lineId} = ${o.lineId} and ${lineOverrides.amount} = 0`,
        );
    }
    if (effects.skippedLineIds.length > 0) {
      await tx
        .delete(lineOverrides)
        .where(
          sql`${lineOverrides.month} = ${month} and ${lineOverrides.amount} = 0 and ${lineOverrides.lineId} in ${list(effects.skippedLineIds)}`,
        );
    }
    if (effects.archivedLineIds.length > 0) {
      await tx
        .update(lines)
        .set({ archivedAt: null })
        .where(sql`${lines.id} in ${list(effects.archivedLineIds)}`);
    }
    if (effects.archivedAccountIds.length > 0) {
      await tx
        .update(accounts)
        .set({ archivedAt: null })
        .where(sql`${accounts.id} in ${list(effects.archivedAccountIds)}`);
    }
    const [close] = await tx
      .update(monthCloses)
      .set({ reopenedAt: at, effects: EMPTY_CLOSE_EFFECTS, updatedAt: at })
      .where(sql`${monthCloses.id} = ${row.id}`)
      .returning();
    if (!close) throw new Error(`No close for ${month}`);
    return { close: legacyClose(close) };
  });
}

/**
 * After a write that touched `months` (a row's old and new counted month):
 * each of them closed carries its late change into today's month, as one
 * `lateChange` entry worth its whole late change less what it already
 * carried into earlier months (0: no entry). Runs in the write's transaction.
 */
export async function carryLateChanges(
  tx: DbOrTx,
  months: readonly MonthKey[],
  today: IsoDate,
): Promise<void> {
  const wanted = [...new Set(months)].sort();
  if (wanted.length === 0) return;
  const closed = await tx
    .select()
    .from(monthCloses)
    .where(
      sql`${monthCloses.month} in ${list(wanted)} and ${monthCloses.reopenedAt} is null`,
    )
    .orderBy(monthCloses.month)
    .for("update");
  if (closed.length === 0) return;
  const rules = await requireRules(tx);
  const into = budgetMonthOf(today, rules);
  for (const close of closed) {
    if (close.month >= into) continue;
    const data = await loadWithRules(tx, rules, close.month, today);
    const total = closePreview(data, []).lateChange;
    const already = data.carried
      .filter(
        (c: CarriedEntry) =>
          c.reason === "lateChange" &&
          c.fromMonth === close.month &&
          c.intoMonth !== into,
      )
      .reduce((sum, c) => sum + c.amount, 0);
    const amount = total - already;
    const key = sql`${carriedEntries.reason} = 'lateChange' and ${carriedEntries.fromMonth} = ${close.month} and ${carriedEntries.intoMonth} = ${into}`;
    if (amount === 0) {
      await tx.delete(carriedEntries).where(key);
      continue;
    }
    const at = nowIso();
    await tx
      .insert(carriedEntries)
      .values({
        id: newId(),
        intoMonth: into,
        amount,
        reason: "lateChange",
        fromMonth: close.month,
        lineId: null,
        createdAt: at,
        updatedAt: at,
      })
      .onConflictDoUpdate({
        target: [carriedEntries.fromMonth, carriedEntries.intoMonth],
        targetWhere: sql`${carriedEntries.reason} = 'lateChange'`,
        set: { amount, updatedAt: at },
      });
  }
}
