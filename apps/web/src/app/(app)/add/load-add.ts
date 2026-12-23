// What Add read through the services, before Add moved to the browser's
// store (`ui/add/add-local.ts`). Kept only for the check-in's loader
// (load-checkin.ts, web-rewire-months), which reads it until it moves too;
// delete it then. Server only.
import "server-only";
import type { Db } from "@pocket/db";
import {
  addDays,
  addMonths,
  budgetMonthOf,
  type Id,
  type IsoDate,
  lineProgress,
  type MonthStartRule,
  monthOf,
  type Transaction,
} from "@pocket/shared";
import { io } from "next/cache";
import { getDb } from "@/server/db";
import { listAccounts } from "@/server/services/accounts";
import { listGroups } from "@/server/services/groups";
import { listLines } from "@/server/services/lines";
import { loadWithRules } from "@/server/services/months";
import { listPots } from "@/server/services/pots";
import { getSettingsResponse } from "@/server/services/settings";
import { listTags } from "@/server/services/tags";
import {
  getTransaction,
  transactionsDatedSince,
  transactionsForMonths,
} from "@/server/services/transactions";
import { allPendingTransfers } from "@/server/services/transfers";
import { serverToday } from "@/server/today";
import type { AddData } from "@/ui/add/add-view";

/** How far back _C’était quoi ?_ remembers a name (quick add § Ranking). */
const WINDOW_DAYS = 180;

/** Request-time only: today and the stored world, never the build's. */
export async function loadAddData(editId?: Id): Promise<AddData> {
  await io();
  return readAddData(getDb(), serverToday(), editId);
}

/**
 * Today, the plan (lines and groups, archived ones too), accounts and pots
 * with their balances, the pending transfers (what each pot owes back, an
 * edit's repay), known tags, the transactions dated in the last 180 days
 * plus those counting for this budget month and the previous one (the
 * suggestions' window; the likely lines look 30 days back), this month's
 * progress by spending line (what's left), and in edit mode the
 * transaction.
 */
export async function readAddData(
  db: Db,
  today: IsoDate,
  editId?: Id,
): Promise<AddData> {
  const [
    { settings, rules: storedRules },
    groups,
    archivedGroups,
    active,
    archived,
    accounts,
    archivedAccounts,
    pots,
    tags,
    pendingTransfers,
  ] = await Promise.all([
    getSettingsResponse(db),
    listGroups(db, {}),
    listGroups(db, { archived: true }),
    listLines(db, {}),
    listLines(db, { archived: true }),
    listAccounts(db, {}),
    listAccounts(db, { archived: true }),
    listPots(db, {}),
    listTags(db),
    allPendingTransfers(db),
  ]);
  const rules: MonthStartRule[] =
    storedRules.length > 0
      ? storedRules
      : [{ fromMonth: monthOf(today), startDay: 1 }];
  const current = budgetMonthOf(today, rules);
  const [months, recent, monthInput, edit] = await Promise.all([
    transactionsForMonths(db, [addMonths(current, -1), current], rules),
    transactionsDatedSince(db, addDays(today, -WINDOW_DAYS)),
    loadWithRules(db, rules, current, today),
    editId ? getTransaction(db, editId) : Promise.resolve(undefined),
  ]);
  return {
    today,
    rules,
    groups: [...groups, ...archivedGroups],
    lines: [...active.lines, ...archived.lines],
    overrides: [...active.overrides, ...archived.overrides],
    accounts: [...accounts, ...archivedAccounts],
    pots,
    pendingTransfers,
    defaultAccountId: settings.defaultAccountId,
    tags,
    transactions: unique([...recent, ...months]),
    closes: monthInput.closes.map(({ month, reopenedAt }) => ({
      month,
      reopenedAt,
    })),
    progress: lineProgress(monthInput, today),
    ...(editId ? { edit: edit && edit.deletedAt === null ? edit : null } : {}),
  };
}

/** Each row once, in the order first seen. */
function unique(rows: Transaction[]): Transaction[] {
  const seen = new Set<string>();
  return rows.filter((tx) => {
    if (seen.has(tx.id)) return false;
    seen.add(tx.id);
    return true;
  });
}
