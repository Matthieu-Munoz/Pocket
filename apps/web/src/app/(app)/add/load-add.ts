// What Add reads, through the services (the only database code). Server only.
import "server-only";
import {
  addMonths,
  budgetMonthOf,
  type Id,
  type IsoDate,
  type MonthStartRule,
  monthOf,
  POCKET_TIME_ZONE,
  todayIn,
} from "@pocket/shared";
import { io } from "next/cache";
import { getDb } from "@/server/db";
import { listAccounts } from "@/server/services/accounts";
import { listGroups } from "@/server/services/groups";
import { listLines } from "@/server/services/lines";
import { listPots } from "@/server/services/pots";
import { getSettingsResponse } from "@/server/services/settings";
import { listTags } from "@/server/services/tags";
import {
  getTransaction,
  transactionsForMonths,
} from "@/server/services/transactions";
import type { AddData } from "@/ui/add/add-view";

/**
 * Today, the plan (lines and groups, archived ones too), accounts and pots,
 * known tags, this budget month's and the previous one's transactions (the
 * likely lines look 30 days back), and in edit mode the transaction.
 */
export async function loadAddData(editId?: Id): Promise<AddData> {
  // Request-time only: today and the stored world, never the build's.
  await io();
  const db = getDb();
  const today: IsoDate = todayIn(POCKET_TIME_ZONE, new Date());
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
  ]);
  const rules: MonthStartRule[] =
    storedRules.length > 0
      ? storedRules
      : [{ fromMonth: monthOf(today), startDay: 1 }];
  const current = budgetMonthOf(today, rules);
  const [transactions, edit] = await Promise.all([
    transactionsForMonths(db, [addMonths(current, -1), current], rules),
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
    defaultAccountId: settings.defaultAccountId,
    tags,
    transactions,
    ...(editId ? { edit: edit && edit.deletedAt === null ? edit : null } : {}),
  };
}
