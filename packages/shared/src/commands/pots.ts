// Pots (the service `pots.ts`), on the local state: money set aside inside a
// savings account.
import { CONFLICT_MESSAGES, ERROR_MESSAGES } from "../api/errors";
import type { Pot } from "../domain/pots";
import type { Id } from "../domain/primitives";
import type { LocalState } from "../local/types";
import {
  conflict,
  created,
  done,
  nextSortOrder,
  notFound,
} from "../views/support";
import type { CommandHandlers, RecordWrite } from "./types";

export const potWrite = (row: Pot): RecordWrite => ({
  kind: "pot",
  id: row.id,
  data: row,
});

/** The sortOrder a new pot takes: last in its account (archived pots included). */
export function nextPotSortOrder(state: LocalState, accountId: Id): number {
  return nextSortOrder(
    state.all("pot").filter((p) => p.accountId === accountId),
  );
}

export const potCommands: CommandHandlers<
  "pot.create" | "pot.patch" | "pot.archive" | "pot.unarchive"
> = {
  /** A pot lives in a savings account (409 otherwise); last in that account unless `sortOrder` is given. */
  "pot.create": (state, { body }, ctx) => {
    if (body.id) {
      const stored = state.get("pot", body.id);
      if (stored) return done([], stored);
    }
    const account = state.get("account", body.accountId);
    if (!account) return notFound();
    if (account.kind !== "savings") {
      return conflict(CONFLICT_MESSAGES.potNeedsSavingsAccount);
    }
    const row: Pot = {
      ...body,
      id: body.id ?? ctx.newId(),
      targetAmount: body.targetAmount ?? null,
      targetMonth: body.targetMonth ?? null,
      sortOrder: body.sortOrder ?? nextPotSortOrder(state, body.accountId),
      archivedAt: null,
      ...created(ctx),
    };
    return done([potWrite(row)], row);
  },

  "pot.patch": (state, { id, body: patch }, ctx) => {
    const current = state.get("pot", id);
    if (!current) return notFound();
    if (Object.keys(patch).length === 0) return done([], current);
    const row: Pot = { ...current, ...patch, updatedAt: ctx.now };
    return done([potWrite(row)], row);
  },

  /** Repeated, it keeps the first archive time and writes nothing. */
  "pot.archive": (state, { id }, ctx) => {
    const current = state.get("pot", id);
    if (!current) return notFound();
    if (current.archivedAt !== null) return done([], current);
    const row: Pot = { ...current, archivedAt: ctx.now, updatedAt: ctx.now };
    return done([potWrite(row)], row);
  },

  /**
   * _Désarchiver_ in _Comptes archivés_ (Phase 6): 404 for an unknown pot;
   * 409 while its account is archived (its account comes back first); a pot
   * not archived is answered as it is.
   */
  "pot.unarchive": (state, { id }, ctx) => {
    const current = state.get("pot", id);
    if (!current) return notFound();
    if (current.archivedAt === null) return done([], current);
    // A deleted account reads as archived (design §7.3).
    const account = state.get("account", current.accountId);
    if (!account || account.archivedAt !== null) {
      // No string of its own in 09-content yet, as the service.
      return conflict(ERROR_MESSAGES.invalid);
    }
    const row: Pot = { ...current, archivedAt: null, updatedAt: ctx.now };
    return done([potWrite(row)], row);
  },
};
