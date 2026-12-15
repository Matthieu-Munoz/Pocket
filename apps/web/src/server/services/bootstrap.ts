// GET bootstrap (roadmap §2.4; phase 2 plan, Task S3 and Decisions: purge):
// everything the phone caches, in one answer. The transactions are those of
// the current budget month and the 12 before it, soft-deleted ones included
// (undo), and those counting for a later month (a salary paid early); the
// plan, accounts and pots come whole, archived rows included, so the phone can
// name what older transactions point at. In the same snapshot, first:
// soft-deleted transactions older than 30 days are deleted for good (except
// those on a dated line in a month automatic entries still reach: phase 3) and
// `sync_ops` rows older than 90 days are pruned. Before the start day the
// bundle has no months and no transactions.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  addMonths,
  type BootstrapResponse,
  budgetMonthOf,
  type IsoDate,
  type MonthKey,
  type Transaction,
} from "@pocket/shared";
import { listOrder, pgCode } from "@/server/api";
import { accountOf } from "./accounts";
import { automaticReach, ensureAutomaticLogged } from "./automatic";
import {
  loadBalanceInputs,
  withAccountBalances,
  withPotBalances,
} from "./balances";
import { recentCheckIns } from "./checkin";
import { closedMonthEditsOf } from "./closed-month-edits";
import { legacyClose } from "./months";
import { ensureSettings, listRules } from "./settings";
import { listTags } from "./tags";
import {
  purgeDeletedBefore,
  transactionsCountingAfter,
  transactionsForMonths,
  transactionsOnInstalmentLines,
} from "./transactions";

const {
  accounts,
  pots,
  groups,
  lines,
  lineOverrides,
  pendingTransfers,
  carriedEntries,
  monthCloses,
  syncOps,
} = schema;

/** How long a soft-deleted transaction stays restorable (plan, Decisions: purge). */
export const PURGE_AFTER_DAYS = 30;

/** How long `sync_ops` keeps an op's result for a resend (hardening plan, Decisions). */
export const SYNC_OPS_KEPT_DAYS = 90;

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
  // Automatic entries due by today first, so the bundle holds them (phase 3).
  await ensureAutomaticLogged(db, opts.today);
  // Two bootstraps at once may purge the same rows or create the settings
  // row together: under repeatable read the later one fails to serialize
  // (40001), or Postgres breaks a deadlock (40P01); it simply runs again on a
  // fresh snapshot.
  for (let attempt = 1; ; attempt++) {
    try {
      return await readBundle(db, opts);
    } catch (error) {
      const code = pgCode(error);
      const retry = code === "40001" || code === "40P01";
      if (!retry || attempt >= BOOTSTRAP_ATTEMPTS) throw error;
    }
  }
}

const BOOTSTRAP_ATTEMPTS = 5;

async function readBundle(
  db: Db,
  opts: { today: IsoDate; now: Date },
): Promise<BootstrapResponse> {
  const ago = (days: number) =>
    new Date(opts.now.getTime() - days * 24 * 60 * 60 * 1000);
  // One snapshot: balances, the month's rows and the plan agree with each
  // other, and with the purge and the settings row made just before.
  return db.transaction(
    async (tx) => {
      // A deleted automatic entry's row stays while its month can still be
      // filled in: without it the entry would be logged again (phase 3).
      const rules = await listRules(tx);
      await purgeDeletedBefore(tx, ago(PURGE_AFTER_DAYS), {
        keepLineRowsFrom: await automaticReach(tx, rules),
      });
      await tx
        .delete(syncOps)
        .where(
          sql`${syncOps.receivedAt} < ${ago(SYNC_OPS_KEPT_DAYS).toISOString()}::timestamptz`,
        );
      const settings = await ensureSettings(tx);
      // Before setup's start day there is no budget month: nothing to cache yet.
      const months: MonthKey[] = [];
      let transactions: Transaction[] = [];
      if (rules.length > 0) {
        const current = budgetMonthOf(opts.today, rules);
        for (let n = CACHED_MONTHS_BEFORE; n >= 0; n--) {
          months.push(addMonths(current, -n));
        }
        const cached = [
          ...(await transactionsCountingAfter(tx, current)),
          ...(await transactionsForMonths(tx, months, rules)),
        ];
        const ids = new Set(cached.map((row) => row.id));
        transactions = [
          ...cached,
          // Older payments of an instalment purchase (instalmentProgress).
          ...(await transactionsOnInstalmentLines(tx)).filter(
            (row) => !ids.has(row.id),
          ),
        ];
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
        accounts: await withAccountBalances(
          tx,
          accountRows.map(accountOf),
          inputs,
        ),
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
        transactions,
        tags: await listTags(tx),
        pendingTransfers: await tx
          .select()
          .from(pendingTransfers)
          .orderBy(pendingTransfers.createdAt, pendingTransfers.id),
        carried: await tx
          .select()
          .from(carriedEntries)
          .orderBy(carriedEntries.intoMonth, carriedEntries.createdAt),
        closes: (
          await tx.select().from(monthCloses).orderBy(monthCloses.month)
        ).map(legacyClose),
        // Phase 6: the last eight weeks' check-ins and the cached months'
        // edit log (_Ajoutée après clôture_).
        checkIns: await recentCheckIns(tx, opts.today),
        closedMonthEdits: await closedMonthEditsOf(tx, months),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read write" },
  );
}
