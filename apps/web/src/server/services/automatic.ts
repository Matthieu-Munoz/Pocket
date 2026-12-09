// Automatic entries (roadmap §2.4; phase 3 plan, Decisions: automatic
// entries, and Settled before wave 3a): the server logs automatic lines on
// their day, whether or not anyone opened the app. Called first by
// `months/:month/summary` and `bootstrap`; by `sync` after the batch's ops,
// before it answers (a skip or a manual row queued offline lands first).
//
// - Months covered: from the later of the first budget month and the month
//   after the latest close that wasn't reopened, through today's.
// - Each `automaticToLog` entry is written `source: "automatic"`, dated on
//   its due date, at the planned amount, counting for its occurrence month,
//   on the line's default account or else the settings' one (none: not
//   logged). Savings lines log a transfer into their pot (none: not logged).
//   Pot-paid bills are plain bills until Phase 4, as for a validated item.
// - The engine skips an occurrence with any row on its line for the month,
//   soft-deleted ones included (`loadMonthInput` brings them), so a deleted
//   entry is never logged again: it comes back as _À valider_. Bootstrap's
//   30-day purge keeps those rows while the loop can reach their month
//   (`automaticReach`): purged, they would let the entry be logged again.
// - Two calls at once (the web and the phone) write one row: the insert does
//   nothing on the partial unique index (one live automatic entry per line
//   and occurrence month).
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  addMonths,
  automaticToLog,
  budgetMonthOf,
  budgetMonthRange,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  newId,
} from "@pocket/shared";
import type { DbOrTx } from "@/server/api";
import { firstBudgetMonth, loadWithRules } from "./months";
import { listRules } from "./settings";

const { monthCloses, transactions } = schema;

/** The first month whose automatic entries may still be missing. */
async function firstOpenMonth(db: DbOrTx, first: MonthKey): Promise<MonthKey> {
  const [row] = await db
    .select({ month: monthCloses.month })
    .from(monthCloses)
    .where(sql`${monthCloses.reopenedAt} is null`)
    .orderBy(sql`${monthCloses.month} desc`)
    .limit(1);
  const afterClose = row ? addMonths(row.month, 1) : first;
  return afterClose > first ? afterClose : first;
}

/**
 * The first budget month `ensureAutomaticLogged` still fills in, and the day
 * it starts on: a row on a line counting for it or later must outlive the
 * purge, soft-deleted or not. Null before setup's start day.
 */
export async function automaticReach(
  db: DbOrTx,
  rules: MonthStartRule[],
): Promise<{ month: MonthKey; start: IsoDate } | null> {
  if (rules.length === 0) return null;
  const month = await firstOpenMonth(db, firstBudgetMonth(rules));
  return { month, start: budgetMonthRange(month, rules).start };
}

/** Logs the automatic entries due by `today` that are missing; answers how many it wrote. */
export async function ensureAutomaticLogged(
  db: DbOrTx,
  today: IsoDate,
): Promise<number> {
  const rules = await listRules(db);
  if (rules.length === 0) return 0;
  const settings = await db.query.settings.findFirst();
  const fallbackAccount = settings?.defaultAccountId ?? null;

  const reach = await automaticReach(db, rules);
  if (!reach) return 0;
  const current = budgetMonthOf(today, rules);
  let written = 0;
  for (let month = reach.month; month <= current; month = addMonths(month, 1)) {
    const input = await loadWithRules(db, rules, month, today);
    for (const entry of automaticToLog(input, today)) {
      const accountId = entry.accountId ?? fallbackAccount;
      if (accountId === null) continue;
      if (entry.type === "transfer" && entry.toAccountId === null) continue;
      const rows = await db
        .insert(transactions)
        .values({
          id: newId(),
          type: entry.type,
          amount: entry.amount,
          date: entry.date,
          countsFor: entry.occurrenceMonth,
          accountId,
          potId: null,
          toAccountId: entry.toAccountId,
          toPotId: entry.toPotId,
          lineId: entry.lineId,
          description: null,
          paidFromPotId: null,
          beforePocket: false,
          source: "automatic",
          occurrenceMonth: entry.occurrenceMonth,
        })
        // The partial unique index: a concurrent call already wrote it.
        .onConflictDoNothing()
        .returning({ id: transactions.id });
      written += rows.length;
    }
  }
  return written;
}
