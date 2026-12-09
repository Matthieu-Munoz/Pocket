// GET bootstrap (roadmap §2.4; phase 2 plan, Task S3 and Decisions: purge):
// everything the phone caches, in one answer. The transactions are those of
// the current budget month and the 12 before it, soft-deleted ones included
// (undo); the plan, accounts and pots come whole, archived rows included, so
// the phone can name what older transactions point at. Soft-deleted
// transactions older than 30 days are deleted for good first.
import "server-only";
import { type Db, schema } from "@pocket/db";
import {
  addMonths,
  type BootstrapResponse,
  budgetMonthOf,
  type IsoDate,
  type MonthKey,
} from "@pocket/shared";
import { listOrder } from "@/server/api";
import {
  loadBalanceInputs,
  withAccountBalances,
  withPotBalances,
} from "./balances";
import { ensureSettings, listRules } from "./settings";
import { listTags } from "./tags";
import { purgeDeletedBefore, transactionsForMonths } from "./transactions";

const {
  accounts,
  pots,
  groups,
  lines,
  lineOverrides,
  pendingTransfers,
  carriedEntries,
  monthCloses,
} = schema;

/** How long a soft-deleted transaction stays restorable (plan, Decisions: purge). */
export const PURGE_AFTER_DAYS = 30;

/** Budget months the cache holds: the current one and this many before it. */
export const CACHED_MONTHS_BEFORE = 12;

export async function getBootstrap(
  db: Db,
  opts: {
    /** Today in Europe/Paris, read once by the route. */
    today: IsoDate;
    /** The server time (`serverTime`, and the purge's 30 days). */
    now: Date;
  },
): Promise<BootstrapResponse> {
  await purgeDeletedBefore(
    db,
    new Date(opts.now.getTime() - PURGE_AFTER_DAYS * 24 * 60 * 60 * 1000),
  );
  // Created on first read: before the read-only snapshot below.
  await ensureSettings(db);

  // One snapshot: balances, the month's rows and the plan agree with each other.
  return db.transaction(
    async (tx) => {
      const settings = await ensureSettings(tx);
      const rules = await listRules(tx);
      // Before setup's start day there is no budget month: nothing to cache yet.
      const months: MonthKey[] = [];
      if (rules.length > 0) {
        const current = budgetMonthOf(opts.today, rules);
        for (let n = CACHED_MONTHS_BEFORE; n >= 0; n--) {
          months.push(addMonths(current, -n));
        }
      }

      const inputs = await loadBalanceInputs(tx);
      const accountRows = await tx
        .select()
        .from(accounts)
        .orderBy(...listOrder(accounts));
      const potRows = await tx
        .select()
        .from(pots)
        .orderBy(...listOrder(pots));

      return {
        today: opts.today,
        serverTime: opts.now.toISOString(),
        months,
        settings,
        rules,
        accounts: await withAccountBalances(tx, accountRows, inputs),
        pots: await withPotBalances(tx, potRows, inputs),
        groups: await tx
          .select()
          .from(groups)
          .orderBy(...listOrder(groups)),
        lines: await tx
          .select()
          .from(lines)
          .orderBy(...listOrder(lines)),
        overrides: await tx
          .select()
          .from(lineOverrides)
          .orderBy(lineOverrides.lineId, lineOverrides.month),
        transactions: await transactionsForMonths(tx, months, rules),
        tags: await listTags(tx),
        pendingTransfers: await tx
          .select()
          .from(pendingTransfers)
          .orderBy(pendingTransfers.createdAt, pendingTransfers.id),
        carried: await tx
          .select()
          .from(carriedEntries)
          .orderBy(carriedEntries.intoMonth, carriedEntries.createdAt),
        closes: await tx.select().from(monthCloses).orderBy(monthCloses.month),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
