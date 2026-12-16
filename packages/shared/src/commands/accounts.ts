// Accounts (the service `accounts.ts`), on the local state.
import { CONFLICT_MESSAGES } from "../api/errors";
import type { Account } from "../domain/accounts";
import type { Id } from "../domain/primitives";
import type { LocalState } from "../local/types";
import {
  conflict,
  created,
  done,
  ensureSettings,
  nextSortOrder,
  notFound,
} from "../views/support";
import { settingsWrite } from "./settings";
import type { CommandHandlers, RecordWrite } from "./types";

const accountWrite = (row: Account): RecordWrite => ({
  kind: "account",
  id: row.id,
  data: row,
});

/** An account a transaction (deleted ones included, until purged) or a line's loan points at. */
function accountInUse(state: LocalState, id: Id): boolean {
  const usedByTx = state
    .records("transaction")
    .some(
      (r) => r.data && (r.data.accountId === id || r.data.toAccountId === id),
    );
  return usedByTx || state.all("line").some((l) => l.loanAccountId === id);
}

export const accountCommands: CommandHandlers<
  | "account.create"
  | "account.patch"
  | "account.archive"
  | "account.unarchive"
  | "account.star"
> = {
  /**
   * Last in the list unless `sortOrder` is given; the first non-loan account
   * becomes `settings.defaultAccountId`. A retry with the client's id answers
   * the stored row and writes nothing.
   */
  "account.create": (state, { body }, ctx) => {
    if (body.id) {
      const stored = state.get("account", body.id);
      if (stored) return done([], stored);
    }
    const row: Account = {
      ...body,
      id: body.id ?? ctx.newId(),
      sortOrder:
        body.sortOrder ??
        nextSortOrder(
          state.records("account").flatMap((r) => (r.data ? [r.data] : [])),
        ),
      archivedAt: null,
      checkedOn: null,
      monthStart: [],
      starred: false,
      ...created(ctx),
    };
    const writes = [accountWrite(row)];
    if (row.kind !== "loan") {
      const { settings } = ensureSettings(state, ctx);
      if (settings.defaultAccountId === null) {
        writes.push(
          settingsWrite({
            ...settings,
            defaultAccountId: row.id,
            updatedAt: ctx.now,
          }),
        );
      }
    }
    return done(writes, row);
  },

  /**
   * A savings account that holds pots can't become another kind. The default
   * account can't become a loan, and an account with transactions, or a loan
   * that a line repays, can't move between loan and another kind: 409.
   */
  "account.patch": (state, { id, body: patch }, ctx) => {
    const current = state.get("account", id);
    if (!current) return notFound();
    if (Object.keys(patch).length === 0) return done([], current);
    if (patch.kind && patch.kind !== "savings" && current.kind === "savings") {
      if (state.all("pot").some((p) => p.accountId === id)) {
        return conflict(CONFLICT_MESSAGES.potNeedsSavingsAccount);
      }
    }
    if (patch.kind && (patch.kind === "loan") !== (current.kind === "loan")) {
      if (patch.kind === "loan") {
        const { settings } = ensureSettings(state, ctx);
        if (settings.defaultAccountId === id) {
          return conflict(CONFLICT_MESSAGES.defaultAccountLoan);
        }
      }
      if (accountInUse(state, id)) {
        return conflict(CONFLICT_MESSAGES.accountKindLocked);
      }
    }
    const row: Account = { ...current, ...patch, updatedAt: ctx.now };
    return done([accountWrite(row)], row);
  },

  /** Refuses a loan (it has no page). Already so, it writes nothing. */
  "account.star": (state, { id, body }, ctx) => {
    const current = state.get("account", id);
    if (!current) return notFound();
    if (current.kind === "loan") return conflict(CONFLICT_MESSAGES.loanStar);
    if (current.starred === body.starred) return done([], current);
    const row: Account = {
      ...current,
      starred: body.starred,
      updatedAt: ctx.now,
    };
    return done([accountWrite(row)], row);
  },

  /** Repeated, it keeps the first archive time and writes nothing. */
  "account.archive": (state, { id }, ctx) => {
    const current = state.get("account", id);
    if (!current) return notFound();
    if (current.archivedAt !== null) return done([], current);
    const row: Account = {
      ...current,
      archivedAt: ctx.now,
      updatedAt: ctx.now,
    };
    return done([accountWrite(row)], row);
  },

  "account.unarchive": (state, { id }, ctx) => {
    const current = state.get("account", id);
    if (!current) return notFound();
    if (current.archivedAt === null) return done([], current);
    const row: Account = { ...current, archivedAt: null, updatedAt: ctx.now };
    return done([accountWrite(row)], row);
  },
};
