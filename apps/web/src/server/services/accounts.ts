// Accounts (roadmap §2.2 `accounts`, §2.5 default account).
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  type Account,
  type AccountWithBalance,
  accountCreateSchema,
  accountPatchSchema,
  CONFLICT_MESSAGES,
  type Id,
  newId,
} from "@pocket/shared";
import type { z } from "zod";
import {
  archivedFilter,
  conflict,
  listOrder,
  nextSortOrder,
  notFound,
  nowIso,
  validate,
} from "@/server/api";
import { withAccountBalances } from "./balances";
import { type Created, createOnce } from "./create-once";
import { claimDefaultAccount, ensureSettings } from "./settings";

const { accounts, lines, transactions } = schema;

/**
 * A row as the domain's account. This database has no own month for an
 * account (owner round 3 keeps it in the sealed records only): always _Comme
 * le budget_. Nor has it the star (`account.star`).
 */
export function accountOf(row: typeof accounts.$inferSelect): Account {
  return { ...row, monthStart: [], starred: false };
}

export async function listAccounts(
  db: Db,
  { archived }: { archived?: boolean },
): Promise<AccountWithBalance[]> {
  const rows = await db
    .select()
    .from(accounts)
    .where(archivedFilter(accounts, archived))
    .orderBy(...listOrder(accounts));
  return withAccountBalances(db, rows.map(accountOf));
}

export async function getAccount(db: Db, id: Id): Promise<Account> {
  const row = await db.query.accounts.findFirst({
    where: (a, { eq }) => eq(a.id, id),
  });
  if (!row) throw notFound();
  return accountOf(row);
}

/**
 * Creates an account, last in the list unless `sortOrder` is given. The first
 * non-loan account becomes `settings.defaultAccountId` (roadmap §2.5).
 */
export async function createAccountOnce(
  db: Db,
  input: z.input<typeof accountCreateSchema>,
): Promise<Created<Account>> {
  const body = validate(accountCreateSchema, input);
  return createOnce({
    id: body.id,
    table: "accounts",
    find: async (id) => {
      const row = await db.query.accounts.findFirst({
        where: (r, { eq }) => eq(r.id, id),
      });
      return row && accountOf(row);
    },
    create: async () => {
      return db.transaction(async (tx) => {
        const sortOrder = body.sortOrder ?? (await nextSortOrder(tx, accounts));
        const [row] = await tx
          .insert(accounts)
          .values({ ...body, id: body.id ?? newId(), sortOrder })
          .returning();
        if (!row) throw new Error("Insert returned no row");
        if (row.kind !== "loan") await claimDefaultAccount(tx, row.id);
        return accountOf(row);
      });
    },
  });
}

/** createAccountOnce without the created flag. */
export async function createAccount(
  db: Db,
  input: z.input<typeof accountCreateSchema>,
): Promise<Account> {
  return (await createAccountOnce(db, input)).row;
}

/**
 * A savings account that holds pots can't become another kind (a pot lives in
 * a savings account). The default account can't become a loan, and an
 * account with transactions, or a loan that a line repays, can't move
 * between loan and another kind: 409.
 */
export async function patchAccount(
  db: Db,
  id: Id,
  input: z.input<typeof accountPatchSchema>,
): Promise<Account> {
  const patch = validate(accountPatchSchema, input);
  return db.transaction(async (tx) => {
    // Locked: PATCH settings reads this row (for share) before making it the
    // default, so the two can't both pass their checks.
    const [current] = await tx
      .select()
      .from(accounts)
      .where(sql`${accounts.id} = ${id}`)
      .for("update");
    if (!current) throw notFound();
    if (Object.keys(patch).length === 0) return accountOf(current);
    if (patch.kind && patch.kind !== "savings" && current.kind === "savings") {
      const pot = await tx.query.pots.findFirst({
        columns: { id: true },
        where: (p, { eq }) => eq(p.accountId, id),
      });
      if (pot) throw conflict(CONFLICT_MESSAGES.potNeedsSavingsAccount);
    }
    if (patch.kind && (patch.kind === "loan") !== (current.kind === "loan")) {
      if (patch.kind === "loan") {
        const { defaultAccountId } = await ensureSettings(tx);
        if (defaultAccountId === id) {
          throw conflict(CONFLICT_MESSAGES.defaultAccountLoan);
        }
      }
      // A loan's transactions mean what is owed, anything else's what is
      // held; a line repaying a loan needs it to stay one.
      const [used] = await tx.execute<{ used: number }>(
        sql`select 1 as used from ${transactions} where ${transactions.accountId} = ${id} or ${transactions.toAccountId} = ${id}
            union all
            select 1 from ${lines} where ${lines.loanAccountId} = ${id}
            limit 1`,
      );
      if (used) throw conflict(CONFLICT_MESSAGES.accountKindLocked);
    }
    const [row] = await tx
      .update(accounts)
      .set(patch)
      .where(sql`${accounts.id} = ${id}`)
      .returning();
    if (!row) throw notFound();
    return accountOf(row);
  });
}

/** Archiving keeps the first archive time when repeated. */
export async function archiveAccount(db: Db, id: Id): Promise<Account> {
  const [row] = await db
    .update(accounts)
    .set({
      archivedAt: sql`coalesce(${accounts.archivedAt}, ${nowIso()}::timestamptz)`,
    })
    .where(sql`${accounts.id} = ${id}`)
    .returning();
  if (!row) throw notFound();
  return accountOf(row);
}

export async function unarchiveAccount(db: Db, id: Id): Promise<Account> {
  const [row] = await db
    .update(accounts)
    .set({ archivedAt: null })
    .where(sql`${accounts.id} = ${id}`)
    .returning();
  if (!row) throw notFound();
  return accountOf(row);
}
